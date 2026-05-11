const express = require('express');
const helmet = require('helmet')
const rateLimit = require('express-rate-limit')
const morgan = require('morgan')
const aiRoutes = require('./routes/ai.routes')
const authRoutes = require('./routes/auth.routes')
const githubRoutes = require('./routes/github.routes')
const projectRoutes = require('./routes/project.routes')
const snippetRoutes = require('./routes/snippet.routes')
const workspaceRoutes = require('./routes/workspace.routes')
const cors = require('cors')
const config = require('./config/env')
const { errorHandler, notFound } = require('./middleware/error.middleware')

const app = express()

const allowedOrigins = new Set([
    config.clientUrl,
    'http://localhost:5173',
    'http://127.0.0.1:5173'
])

app.use(helmet())
app.use(rateLimit({
    windowMs: config.rateLimitWindowMs,
    max: config.nodeEnv === 'development' ? Math.max(config.rateLimitMax, 5000) : config.rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({
        message: 'Too many requests from this browser. Please wait a minute, then try again.'
    })
}))
app.use(morgan(config.nodeEnv === 'test' ? 'tiny' : 'combined'))
app.use(cors({
    origin: Array.from(allowedOrigins),
    credentials: true
}))

app.use(express.json({ limit: '1mb' }))

app.get('/', (req, res) => {
    res.json({ status: 'ok', name: 'CodePilot AI API' })
})

app.get('/api/v1/health', (req, res) => {
    res.json({ status: 'ok', name: 'CodePilot AI API' })
})

app.use('/api/v1/auth', authRoutes)
app.use('/api/v1/ai', aiRoutes)
app.use('/api/v1/github', githubRoutes)
app.use('/api/v1/projects', projectRoutes)
app.use('/api/v1/snippets', snippetRoutes)
app.use('/api/v1/workspaces', workspaceRoutes)

app.use(notFound)
app.use(errorHandler)

module.exports = app
