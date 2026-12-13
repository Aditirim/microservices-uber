const userModel = require('../models/user.model');
const blacklisttokenModel = require('../models/blacklisttoken.model');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { subscribeToQueue } = require('../service/rabbit')
const EventEmitter = require('events');
const rideEventEmitter = new EventEmitter();

module.exports.register = async (req, res) => {
    try {
        const { name, email, password } = req.body;
        const user = await userModel.findOne({ email });

        if (user) {
            return res.status(400).json({ message: 'User already exists' });
        }

        const hash = await bcrypt.hash(password, 10);
        const newUser = new userModel({ name, email, password: hash });

        await newUser.save();

        const token = jwt.sign({ id: newUser._id }, process.env.JWT_SECRET, { expiresIn: '1h' });

        res.cookie('token', token);

        delete newUser._doc.password;

        res.send({ token, newUser });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

module.exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await userModel
            .findOne({ email })
            .select('+password');

        if (!user) {
            return res.status(400).json({ message: 'Invalid email or password' });
        }

        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(400).json({ message: 'Invalid email or password' });
        }


        const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '1h' });

        delete user._doc.password;

        res.cookie('token', token);

        res.send({ token, user });

    } catch (error) {

        res.status(500).json({ message: error.message });
    }

}

module.exports.logout = async (req, res) => {
    try {
        const token = req.cookies.token;
        await blacklisttokenModel.create({ token });
        res.clearCookie('token');
        res.send({ message: 'User logged out successfully' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

module.exports.profile = async (req, res) => {
    try {
        res.send(req.user);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

const LONG_POLL_TIMEOUT_MS = 30000;
const BUFFER_TTL_MS = 60000;
const MAX_BUFFERED_USERS = 500;
const MAX_BUFFERED_EVENTS_PER_USER = 10;
const UNKEYED_USER_KEY = '__any__';

// Short-lived in-memory buffer so events arriving briefly between poll requests are not lost.
const missedAcceptedRides = new Map();

function pruneExpiredEvents(now = Date.now()) {
    for (const [key, entries] of missedAcceptedRides.entries()) {
        const active = entries.filter((entry) => entry.expiresAt > now);
        if (active.length === 0) {
            missedAcceptedRides.delete(key);
        } else if (active.length !== entries.length) {
            missedAcceptedRides.set(key, active);
        }
    }
}

function bufferAcceptedRide(data) {
    const now = Date.now();
    pruneExpiredEvents(now);
    const key = data && data.user ? String(data.user) : UNKEYED_USER_KEY;
    if (!missedAcceptedRides.has(key) && missedAcceptedRides.size >= MAX_BUFFERED_USERS) {
        const oldestKey = missedAcceptedRides.keys().next().value;
        missedAcceptedRides.delete(oldestKey);
    }
    const entries = missedAcceptedRides.get(key) || [];
    // Evict oldest event for this user (FIFO drop-oldest) to cap per-user buffer memory.
    while (entries.length >= MAX_BUFFERED_EVENTS_PER_USER) {
        entries.shift();
    }
    entries.push({ data, expiresAt: now + BUFFER_TTL_MS });
    missedAcceptedRides.set(key, entries);
}

function popBufferedAcceptedRide(userId) {
    const now = Date.now();
    pruneExpiredEvents(now);
    const key = userId ? String(userId) : UNKEYED_USER_KEY;
    const entries = missedAcceptedRides.get(key);
    if (!entries || entries.length === 0) return null;
    const next = entries.shift();
    if (entries.length === 0) {
        missedAcceptedRides.delete(key);
    }
    return next.data;
}

function isMatchingUserEvent(reqUserId, data) {
    if (!reqUserId || !data || !data.user) return true;
    return String(data.user) === String(reqUserId);
}

module.exports.acceptedRide = async (req, res) => {
    const reqUserId = req.user && req.user._id ? String(req.user._id) : null;

    // Deliver immediately if an accepted-ride event arrived between polls
    const buffered = popBufferedAcceptedRide(reqUserId);
    if (buffered) {
        if (!res.headersSent && !res.writableEnded) {
            return res.send(buffered);
        }
        return;
    }

    let settled = false;
    let timeoutId = null;

    const cleanup = () => {
        if (timeoutId) {
            clearTimeout(timeoutId);
            timeoutId = null;
        }
        rideEventEmitter.removeListener('ride-accepted', onRideAccepted);
        if (typeof req.removeListener === 'function') {
            req.removeListener('aborted', onClientAbort);
        }
        if (typeof res.removeListener === 'function') {
            res.removeListener('close', onResponseClose);
        }
    };

    const onRideAccepted = (data, deliveryTracker) => {
        if (deliveryTracker?.delivered) return;
        if (settled || res.headersSent || res.writableEnded) return;
        if (!isMatchingUserEvent(reqUserId, data)) return;

        settled = true;
        if (deliveryTracker) {
            deliveryTracker.delivered = true;
        }
        cleanup();
        res.send(data);
    };

    const onTimeout = () => {
        if (settled || res.headersSent || res.writableEnded) {
            cleanup();
            return;
        }
        settled = true;
        cleanup();
        res.status(204).send();
    };

    const onClientAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
    };

    const onResponseClose = () => {
        if (settled || res.writableEnded) return;
        settled = true;
        cleanup();
    };

    rideEventEmitter.on('ride-accepted', onRideAccepted);
    if (typeof req.on === 'function') {
        req.on('aborted', onClientAbort);
    }
    if (typeof res.on === 'function') {
        res.on('close', onResponseClose);
    }

    timeoutId = setTimeout(onTimeout, LONG_POLL_TIMEOUT_MS);
};

async function handleRideAcceptedMessage(msg) {
    const data = JSON.parse(msg);
    const deliveryTracker = { delivered: false };
    rideEventEmitter.emit('ride-accepted', data, deliveryTracker);
    if (!deliveryTracker.delivered) {
        bufferAcceptedRide(data);
    }
}

subscribeToQueue('ride-accepted', handleRideAcceptedMessage).catch((err) => {
    console.error('Failed to subscribe to ride-accepted queue:', err.message);
});

module.exports._internal = {
    rideEventEmitter,
    handleRideAcceptedMessage,
    clearBufferedEvents: () => missedAcceptedRides.clear(),
    LONG_POLL_TIMEOUT_MS,
    BUFFER_TTL_MS,
    MAX_BUFFERED_EVENTS_PER_USER,
};