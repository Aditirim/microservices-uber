const dotenv = require('dotenv')
dotenv.config()
const express = require('express')
const expressProxy = require('express-http-proxy')

const app = express()

const PORT = process.env.PORT || 3000
const USER_SERVICE_URL = process.env.USER_SERVICE_URL || 'http://localhost:3001'
const CAPTAIN_SERVICE_URL = process.env.CAPTAIN_SERVICE_URL || 'http://localhost:3002'
const RIDE_SERVICE_URL = process.env.RIDE_SERVICE_URL || 'http://localhost:3003'
const ALLOWED_ORIGINS = (process.env.CORS_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)

app.use((req, res, next) => {
    const requestOrigin = req.headers.origin
    if (requestOrigin && ALLOWED_ORIGINS.includes(requestOrigin)) {
        res.setHeader('Access-Control-Allow-Origin', requestOrigin)
        res.setHeader('Vary', 'Origin')
        res.setHeader('Access-Control-Allow-Credentials', 'true')
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS')
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    }

    if (req.method === 'OPTIONS') {
        return res.sendStatus(204)
    }

    next()
})

app.get('/health', (req, res) => res.status(200).json({ status: 'ok' }))

app.use('/user', expressProxy(USER_SERVICE_URL))
app.use('/captain', expressProxy(CAPTAIN_SERVICE_URL))
app.use('/ride', expressProxy(RIDE_SERVICE_URL))


app.listen(PORT, () => {
    console.log(`Gateway server listening on port ${PORT}`)
})