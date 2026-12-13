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

const userController = require('../controllers/user.controller');

function createMockReqRes(userId = 'user-1') {
    const req = new EventEmitter();
    req.user = userId ? { _id: userId } : undefined;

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

    res.send = (payload) => {
        if (res.headersSent || res.writableEnded) {
            throw new Error('ERR_HTTP_HEADERS_SENT');
        }
        res.headersSent = true;
        res.writableEnded = true;
        res.sendCalls += 1;
        res.sentPayloads.push(payload);
        return res;
    };

    return { req, res };
}

test('subscribes to ride-accepted queue', () => {
    assert.equal(capturedQueueName, 'ride-accepted');
    assert.equal(typeof capturedHandler, 'function');
});

test('1. RabbitMQ event arrives before timeout -> HTTP 200 and timer is cleared', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    userController._internal.clearBufferedEvents();

    const { req, res } = createMockReqRes('u1');
    await userController.acceptedRide(req, res);

    assert.equal(userController._internal.rideEventEmitter.listenerCount('ride-accepted'), 1);

    const ridePayload = { _id: 'ride-100', user: 'u1', status: 'accepted' };
    await capturedHandler(JSON.stringify(ridePayload));

    assert.equal(res.statusCode, 200);
    assert.equal(res.sendCalls, 1);
    assert.deepEqual(res.sentPayloads[0], ridePayload);
    assert.equal(userController._internal.rideEventEmitter.listenerCount('ride-accepted'), 0);

    // Advancing past 30s must NOT trigger 204 or ERR_HTTP_HEADERS_SENT
    t.mock.timers.tick(userController._internal.LONG_POLL_TIMEOUT_MS + 1000);
    assert.equal(res.sendCalls, 1);
});

test('2. Timeout happens before an event -> HTTP 204', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    userController._internal.clearBufferedEvents();

    const { req, res } = createMockReqRes('u2');
    await userController.acceptedRide(req, res);

    t.mock.timers.tick(userController._internal.LONG_POLL_TIMEOUT_MS);

    assert.equal(res.statusCode, 204);
    assert.equal(res.sendCalls, 1);
    assert.equal(userController._internal.rideEventEmitter.listenerCount('ride-accepted'), 0);
});

test('3. Event arrives after timeout -> no second response, no crash', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    userController._internal.clearBufferedEvents();

    const { req, res } = createMockReqRes('u3');
    await userController.acceptedRide(req, res);

    t.mock.timers.tick(userController._internal.LONG_POLL_TIMEOUT_MS);
    assert.equal(res.statusCode, 204);
    assert.equal(res.sendCalls, 1);

    // Late RabbitMQ event arrives after response already timed out
    await capturedHandler(JSON.stringify({ _id: 'ride-late', user: 'u3', status: 'accepted' }));

    assert.equal(res.sendCalls, 1);
    assert.equal(res.statusCode, 204);
    userController._internal.clearBufferedEvents();
});

test('4. Client disconnects before event -> listener and timer cleaned up', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    userController._internal.clearBufferedEvents();

    const { req, res } = createMockReqRes('u4');
    await userController.acceptedRide(req, res);
    assert.equal(userController._internal.rideEventEmitter.listenerCount('ride-accepted'), 1);

    // Simulate premature socket close
    res.emit('close');

    assert.equal(userController._internal.rideEventEmitter.listenerCount('ride-accepted'), 0);

    // Timer firing after disconnect must not send anything
    t.mock.timers.tick(userController._internal.LONG_POLL_TIMEOUT_MS + 1000);
    assert.equal(res.sendCalls, 0);

    // Also test req aborted path
    const pair2 = createMockReqRes('u4b');
    await userController.acceptedRide(pair2.req, pair2.res);
    assert.equal(userController._internal.rideEventEmitter.listenerCount('ride-accepted'), 1);
    pair2.req.emit('aborted');
    assert.equal(userController._internal.rideEventEmitter.listenerCount('ride-accepted'), 0);
    t.mock.timers.tick(userController._internal.LONG_POLL_TIMEOUT_MS + 1000);
    assert.equal(pair2.res.sendCalls, 0);
});

test('5. Multiple sequential long-poll requests -> no listener leaks', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    userController._internal.clearBufferedEvents();

    for (let i = 0; i < 20; i += 1) {
        const { req, res } = createMockReqRes(`user-${i}`);
        await userController.acceptedRide(req, res);

        if (i % 3 === 0) {
            await capturedHandler(JSON.stringify({ _id: `r-${i}`, user: `user-${i}`, status: 'accepted' }));
            assert.equal(res.statusCode, 200);
        } else if (i % 3 === 1) {
            t.mock.timers.tick(userController._internal.LONG_POLL_TIMEOUT_MS);
            assert.equal(res.statusCode, 204);
        } else {
            res.emit('close');
            assert.equal(res.sendCalls, 0);
        }
    }

    assert.equal(userController._internal.rideEventEmitter.listenerCount('ride-accepted'), 0);
});

test('6. Associates ride-accepted events to intended user and buffers missed events', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    userController._internal.clearBufferedEvents();

    const userA = createMockReqRes('user-A');
    await userController.acceptedRide(userA.req, userA.res);

    // Event for user-B arrives while only user-A is listening -> user-A keeps waiting, user-B event is buffered
    await capturedHandler(JSON.stringify({ _id: 'ride-B', user: 'user-B', status: 'accepted' }));
    assert.equal(userA.res.sendCalls, 0);
    assert.equal(userController._internal.rideEventEmitter.listenerCount('ride-accepted'), 1);

    // user-B connects slightly later and immediately receives buffered event
    const userB = createMockReqRes('user-B');
    await userController.acceptedRide(userB.req, userB.res);
    assert.equal(userB.res.sendCalls, 1);
    assert.equal(userB.res.sentPayloads[0]._id, 'ride-B');

    // Now user-A's event arrives
    await capturedHandler(JSON.stringify({ _id: 'ride-A', user: 'user-A', status: 'accepted' }));
    assert.equal(userA.res.sendCalls, 1);
    assert.equal(userA.res.sentPayloads[0]._id, 'ride-A');
    assert.equal(userController._internal.rideEventEmitter.listenerCount('ride-accepted'), 0);
});

test('7. RabbitMQ subscribeToQueue awaits callback before ack and nacks malformed messages', async () => {
    const amqplibPath = require.resolve('amqplib');
    let consumeHandler = null;
    const acked = [];
    const nacked = [];

    const fakeChannel = {
        on: () => {},
        assertQueue: async () => {},
        consume: (_queue, fn) => {
            consumeHandler = fn;
        },
        ack: (msg) => acked.push(msg),
        nack: (msg, allUpTo, requeue) => nacked.push({ msg, allUpTo, requeue }),
        sendToQueue: () => {},
    };

    delete require.cache[rabbitPath];
    require.cache[amqplibPath] = {
        id: amqplibPath,
        filename: amqplibPath,
        loaded: true,
        exports: {
            connect: async () => ({
                on: () => {},
                createChannel: async () => fakeChannel,
            }),
        },
    };

    const rabbit = require('../service/rabbit');
    let finishedAsync = false;
    await rabbit.subscribeToQueue('ride-accepted', async (raw) => {
        const parsed = JSON.parse(raw);
        await new Promise((r) => setTimeout(r, 10));
        finishedAsync = Boolean(parsed.ok);
    });

    const goodMsg = { content: Buffer.from(JSON.stringify({ ok: true })) };
    await consumeHandler(goodMsg);
    assert.equal(finishedAsync, true);
    assert.deepEqual(acked, [goodMsg]);

    const badMsg = { content: Buffer.from('{bad-json') };
    await consumeHandler(badMsg);
    assert.equal(nacked.length, 1);
    assert.equal(nacked[0].msg, badMsg);
    assert.equal(nacked[0].requeue, false);
});

test('8. Caps buffered events per user (FIFO drop-oldest) and preserves 60s TTL', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    userController._internal.clearBufferedEvents();

    const maxPerUser = userController._internal.MAX_BUFFERED_EVENTS_PER_USER;
    assert.equal(maxPerUser, 10);

    // Buffer 12 events while user-cap is not polling -> oldest 2 evicted, newest 10 kept FIFO
    for (let i = 0; i < 12; i += 1) {
        await userController._internal.handleRideAcceptedMessage(
            JSON.stringify({ _id: `ride-${i}`, user: 'user-cap', status: 'accepted' })
        );
    }

    const received = [];
    for (let i = 0; i < 10; i += 1) {
        const { req, res } = createMockReqRes('user-cap');
        await userController.acceptedRide(req, res);
        assert.equal(res.sendCalls, 1);
        received.push(res.sentPayloads[0]._id);
    }

    assert.deepEqual(received, [
        'ride-2', 'ride-3', 'ride-4', 'ride-5', 'ride-6',
        'ride-7', 'ride-8', 'ride-9', 'ride-10', 'ride-11',
    ]);

    // Buffer one more event, then advance past 60s TTL -> expired event must not be delivered
    await userController._internal.handleRideAcceptedMessage(
        JSON.stringify({ _id: 'ride-exp', user: 'user-cap', status: 'accepted' })
    );
    t.mock.timers.tick(userController._internal.BUFFER_TTL_MS + 1);

    const latePair = createMockReqRes('user-cap');
    await userController.acceptedRide(latePair.req, latePair.res);
    assert.equal(latePair.res.sendCalls, 0);

    // Clean up latePair timeout
    latePair.res.emit('close');
});

test('9. Simultaneous long-poll requests for same user -> only first receives event, second stays pending', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    userController._internal.clearBufferedEvents();

    const first = createMockReqRes('same-user');
    const second = createMockReqRes('same-user');

    await userController.acceptedRide(first.req, first.res);
    await userController.acceptedRide(second.req, second.res);

    assert.equal(userController._internal.rideEventEmitter.listenerCount('ride-accepted'), 2);

    // First ride-accepted event should settle ONLY the first request
    await userController._internal.handleRideAcceptedMessage(
        JSON.stringify({ _id: 'ride-first', user: 'same-user', status: 'accepted' })
    );

    assert.equal(first.res.sendCalls, 1);
    assert.equal(first.res.sentPayloads[0]._id, 'ride-first');
    assert.equal(second.res.sendCalls, 0);
    assert.equal(userController._internal.rideEventEmitter.listenerCount('ride-accepted'), 1);

    // Second ride-accepted event should then settle the second request
    await userController._internal.handleRideAcceptedMessage(
        JSON.stringify({ _id: 'ride-second', user: 'same-user', status: 'accepted' })
    );

    assert.equal(second.res.sendCalls, 1);
    assert.equal(second.res.sentPayloads[0]._id, 'ride-second');
    assert.equal(userController._internal.rideEventEmitter.listenerCount('ride-accepted'), 0);

    // Advancing timers must not trigger late 204s
    t.mock.timers.tick(userController._internal.LONG_POLL_TIMEOUT_MS + 1000);
    assert.equal(first.res.sendCalls, 1);
    assert.equal(second.res.sendCalls, 1);
});
