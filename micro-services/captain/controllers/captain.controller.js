const captainModel = require('../models/captain.model');
const blacklisttokenModel = require('../models/blacklisttoken.model');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { subscribeToQueue } = require('../service/rabbit')

const pendingRequests = [];

module.exports.register = async (req, res) => {
    try {
        const { name, email, password } = req.body;
        const captain = await captainModel.findOne({ email });

        if (captain) {
            return res.status(400).json({ message: 'captain already exists' });
        }

        const hash = await bcrypt.hash(password, 10);
        const newcaptain = new captainModel({ name, email, password: hash });

        await newcaptain.save();

        const token = jwt.sign({ id: newcaptain._id }, process.env.JWT_SECRET, { expiresIn: '1h' });

        res.cookie('token', token);

        delete newcaptain._doc.password;

        res.send({ token, newcaptain });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

module.exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;
        const captain = await captainModel
            .findOne({ email })
            .select('+password');

        if (!captain) {
            return res.status(400).json({ message: 'Invalid email or password' });
        }

        const isMatch = await bcrypt.compare(password, captain.password);

        if (!isMatch) {
            return res.status(400).json({ message: 'Invalid email or password' });
        }


        const token = jwt.sign({ id: captain._id }, process.env.JWT_SECRET, { expiresIn: '1h' });

        delete captain._doc.password;

        res.cookie('token', token);

        res.send({ token, captain });

    } catch (error) {

        res.status(500).json({ message: error.message });
    }

}

module.exports.logout = async (req, res) => {
    try {
        const token = req.cookies.token;
        await blacklisttokenModel.create({ token });
        res.clearCookie('token');
        res.send({ message: 'captain logged out successfully' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

module.exports.profile = async (req, res) => {
    try {
        res.send(req.captain);
    } catch (error) {
        console.log(error);
        res.status(500).json({ message: error.message });
    }
}

module.exports.toggleAvailability = async (req, res) => {
    try {
        const captain = await captainModel.findById(req.captain._id);
        captain.isAvailable = !captain.isAvailable;
        await captain.save();
        res.send(captain);
    } catch (error) {

        res.status(500).json({ message: error.message });
    }
}

const LONG_POLL_TIMEOUT_MS = 30000;
const BUFFER_TTL_MS = 60000;
const MAX_BUFFERED_RIDES = 100;

// Short-lived buffer so new-ride events arriving briefly before a captain polls are not lost.
const unclaimedNewRides = [];

function pruneExpiredRides(now = Date.now()) {
    while (unclaimedNewRides.length > 0 && unclaimedNewRides[0].expiresAt <= now) {
        unclaimedNewRides.shift();
    }
}

function bufferNewRide(rideData) {
    const now = Date.now();
    pruneExpiredRides(now);
    if (unclaimedNewRides.length >= MAX_BUFFERED_RIDES) {
        unclaimedNewRides.shift();
    }
    unclaimedNewRides.push({ data: rideData, expiresAt: now + BUFFER_TTL_MS });
}

function popBufferedNewRide() {
    pruneExpiredRides(Date.now());
    const entry = unclaimedNewRides.shift();
    return entry ? entry.data : null;
}

module.exports.waitForNewRide = async (req, res) => {
    const buffered = popBufferedNewRide();
    if (buffered) {
        if (!res.headersSent && !res.writableEnded) {
            return res.json(buffered);
        }
        return;
    }

    let settled = false;
    let timeoutId = null;

    const removePending = () => {
        const idx = pendingRequests.indexOf(entry);
        if (idx !== -1) {
            pendingRequests.splice(idx, 1);
        }
    };

    const cleanup = () => {
        if (timeoutId) {
            clearTimeout(timeoutId);
            timeoutId = null;
        }
        removePending();
        if (typeof req.removeListener === 'function') {
            req.removeListener('aborted', onClientAbort);
        }
        if (typeof res.removeListener === 'function') {
            res.removeListener('close', onResponseClose);
        }
    };

    const deliver = (rideData) => {
        if (settled || res.headersSent || res.writableEnded) return false;
        settled = true;
        cleanup();
        res.json(rideData);
        return true;
    };

    const onTimeout = () => {
        if (settled || res.headersSent || res.writableEnded) {
            cleanup();
            return;
        }
        settled = true;
        cleanup();
        res.status(204).end(); // No Content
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

    const entry = {
        deliver,
        isActive: () => !settled && !res.headersSent && !res.writableEnded,
    };

    pendingRequests.push(entry);

    if (typeof req.on === 'function') {
        req.on('aborted', onClientAbort);
    }
    if (typeof res.on === 'function') {
        res.on('close', onResponseClose);
    }

    timeoutId = setTimeout(onTimeout, LONG_POLL_TIMEOUT_MS);
};

async function handleNewRideMessage(data) {
    const rideData = JSON.parse(data);

    let delivered = false;
    while (pendingRequests.length > 0) {
        const entry = pendingRequests.shift();
        if (!entry || typeof entry.isActive !== 'function' || !entry.isActive()) {
            continue;
        }
        if (typeof entry.deliver === 'function' && entry.deliver(rideData)) {
            delivered = true;
            break;
        }
    }

    if (!delivered) {
        bufferNewRide(rideData);
    }
}

subscribeToQueue('new-ride', handleNewRideMessage).catch((err) => {
    console.error('Failed to subscribe to new-ride queue:', err.message);
});

module.exports._internal = {
    pendingRequests,
    handleNewRideMessage,
    clearBufferedRides: () => {
        unclaimedNewRides.length = 0;
    },
    LONG_POLL_TIMEOUT_MS,
};