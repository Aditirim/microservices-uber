const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const path = require('node:path');

// Capture subscribeToQueue callback by stubbing ../service/rabbit before loading controller
const rabbitPath = path.resolve(__dirname, '../service/rabbit.js');
let capturedQueueName = null;
let capturedHandler = null;

require.cache[rabbitPath] = {
    id: rabbitPath,
    filename: rabbitPath,
    loaded: true,
    exports: {
        connect: async () => {},
        publishToQueue: async () => {},
        subscribeToQueue: async (queueName, cb) => {
            capturedQueueName = queueName;
            capturedHandler = cb;
        },
    },
};

const captainController = require('../controllers/captain.controller');

function createMockReqRes(captainId = 'cap-1') {
    const req = new EventEmitter();
    req.captain = { _id: captainId };

    const res = new EventEmitter();
    res.statusCode = 200;
    res.headersSent = false;
    res.writableEnded = false;
    res.sendCalls = 0;
    res.sentPayloads = [];

    res.status = (code) => {
        if (res.headersSent) {
            throw new Error('ERR_HTTP_HEADERS_SENT');
        }
        res.statusCode = code;
        return res;
    };

    res.json = (payload) => {
        if (res.headersSent || res.writableEnded) {
            throw new Error('ERR_HTTP_HEADERS_SENT');
        }
        res.headersSent = true;
        res.writableEnded = true;
        res.sendCalls += 1;
        res.sentPayloads.push(payload);
        return res;
    };

    res.end = () => {
        if (res.headersSent || res.writableEnded) {
            throw new Error('ERR_HTTP_HEADERS_SENT');
        }
        res.headersSent = true;
        res.writableEnded = true;
        res.sendCalls += 1;
        return res;
    };

    return { req, res };
}

test('subscribes to new-ride queue', () => {
    assert.equal(capturedQueueName, 'new-ride');
    assert.equal(typeof capturedHandler, 'function');
});

test('1. RabbitMQ new-ride arrives before timeout -> HTTP 200 and timer cleared', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    captainController._internal.clearBufferedRides();

    const { req, res } = createMockReqRes('c1');
    await captainController.waitForNewRide(req, res);
    assert.equal(captainController._internal.pendingRequests.length, 1);

    const ridePayload = { _id: 'ride-200', pickup: 'Gate', destination: 'Station', status: 'requested' };
    await capturedHandler(JSON.stringify(ridePayload));

    assert.equal(res.statusCode, 200);
    assert.equal(res.sendCalls, 1);
    assert.deepEqual(res.sentPayloads[0], ridePayload);
    assert.equal(captainController._internal.pendingRequests.length, 0);

    // Advancing past 30s must NOT trigger 204 or ERR_HTTP_HEADERS_SENT
    t.mock.timers.tick(captainController._internal.LONG_POLL_TIMEOUT_MS + 1000);
    assert.equal(res.sendCalls, 1);
});

test('2. Timeout happens before new-ride event -> HTTP 204', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    captainController._internal.clearBufferedRides();

    const { req, res } = createMockReqRes('c2');
    await captainController.waitForNewRide(req, res);

    t.mock.timers.tick(captainController._internal.LONG_POLL_TIMEOUT_MS);

    assert.equal(res.statusCode, 204);
    assert.equal(res.sendCalls, 1);
    assert.equal(captainController._internal.pendingRequests.length, 0);
});

test('3. Event arrives after timeout -> no second response, no crash', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    captainController._internal.clearBufferedRides();

    const { req, res } = createMockReqRes('c3');
    await captainController.waitForNewRide(req, res);

    t.mock.timers.tick(captainController._internal.LONG_POLL_TIMEOUT_MS);
    assert.equal(res.statusCode, 204);
    assert.equal(res.sendCalls, 1);

    await capturedHandler(JSON.stringify({ _id: 'ride-late', status: 'requested' }));
    assert.equal(res.sendCalls, 1);
    assert.equal(res.statusCode, 204);
    captainController._internal.clearBufferedRides();
});

test('4. Client disconnects before event -> pending entry and timer cleaned up', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    captainController._internal.clearBufferedRides();

    const { req, res } = createMockReqRes('c4');
    await captainController.waitForNewRide(req, res);
    assert.equal(captainController._internal.pendingRequests.length, 1);

    res.emit('close');
    assert.equal(captainController._internal.pendingRequests.length, 0);

    t.mock.timers.tick(captainController._internal.LONG_POLL_TIMEOUT_MS + 1000);
    assert.equal(res.sendCalls, 0);

    const pair2 = createMockReqRes('c4b');
    await captainController.waitForNewRide(pair2.req, pair2.res);
    assert.equal(captainController._internal.pendingRequests.length, 1);
    pair2.req.emit('aborted');
    assert.equal(captainController._internal.pendingRequests.length, 0);
    t.mock.timers.tick(captainController._internal.LONG_POLL_TIMEOUT_MS + 1000);
    assert.equal(pair2.res.sendCalls, 0);
});

test('5. Multiple sequential long-poll requests -> no pending listener leaks', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    captainController._internal.clearBufferedRides();

    for (let i = 0; i < 20; i += 1) {
        const { req, res } = createMockReqRes(`cap-${i}`);
        await captainController.waitForNewRide(req, res);

        if (i % 3 === 0) {
            await capturedHandler(JSON.stringify({ _id: `r-${i}`, status: 'requested' }));
            assert.equal(res.statusCode, 200);
        } else if (i % 3 === 1) {
            t.mock.timers.tick(captainController._internal.LONG_POLL_TIMEOUT_MS);
            assert.equal(res.statusCode, 204);
        } else {
            res.emit('close');
            assert.equal(res.sendCalls, 0);
        }
    }

    assert.equal(captainController._internal.pendingRequests.length, 0);
});

test('6. Buffers unclaimed new-ride briefly when no captain listener is active', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    captainController._internal.clearBufferedRides();

    // Ride created 500ms before captain starts polling
    await capturedHandler(JSON.stringify({ _id: 'ride-buffered', pickup: 'A', destination: 'B', status: 'requested' }));

    const { req, res } = createMockReqRes('cap-late');
    await captainController.waitForNewRide(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.sendCalls, 1);
    assert.equal(res.sentPayloads[0]._id, 'ride-buffered');
    assert.equal(captainController._internal.pendingRequests.length, 0);
});

test('7. Delivers new-ride to only ONE active captain and removes inactive requests', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    captainController._internal.clearBufferedRides();

    // Inactive entry already settled before arrival
    const staleCap = createMockReqRes('cap-stale');
    staleCap.res.headersSent = true;
    await captainController.waitForNewRide(staleCap.req, staleCap.res);

    const cap1 = createMockReqRes('cap-1');
    const cap2 = createMockReqRes('cap-2');
    await captainController.waitForNewRide(cap1.req, cap1.res);
    await captainController.waitForNewRide(cap2.req, cap2.res);

    assert.equal(captainController._internal.pendingRequests.length, 3);

    // First ride goes ONLY to cap1 (staleCap skipped & removed, cap2 remains waiting)
    await capturedHandler(JSON.stringify({ _id: 'ride-1', status: 'requested' }));
    assert.equal(staleCap.res.sendCalls, 0);
    assert.equal(cap1.res.sendCalls, 1);
    assert.equal(cap1.res.sentPayloads[0]._id, 'ride-1');
    assert.equal(cap2.res.sendCalls, 0);
    assert.equal(captainController._internal.pendingRequests.length, 1);

    // Second ride goes to cap2
    await capturedHandler(JSON.stringify({ _id: 'ride-2', status: 'requested' }));
    assert.equal(cap2.res.sendCalls, 1);
    assert.equal(cap2.res.sentPayloads[0]._id, 'ride-2');
    assert.equal(captainController._internal.pendingRequests.length, 0);

    // Advancing timer must not trigger any late 204
    t.mock.timers.tick(captainController._internal.LONG_POLL_TIMEOUT_MS + 1000);
    assert.equal(cap1.res.sendCalls, 1);
    assert.equal(cap2.res.sendCalls, 1);
});
