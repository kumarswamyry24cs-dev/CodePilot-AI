const aiService = require("../services/ai.service");
const { createId, now, read, write } = require("../data/store");
const { trackUsage } = require("../services/usage.service");

function getScoreFromReview(review) {
    const match = String(review).match(/(?:score|rating)\D+(\d{1,3})/i);
    if (!match) return null;

    const score = Number(match[1]);
    if (Number.isNaN(score)) return null;

    return Math.max(0, Math.min(100, score));
}

module.exports.getReview = async (req, res) => {
    const { code, language = "javascript", projectId = null, workspaceId = null, source = "editor", filePath = null, mode = "file" } = req.body;

    if (!code) {
        return res.status(400).json({ message: "Code is required" });
    }

    const response = await aiService.generateContent(code, { language, mode });
    const reviewRecord = {
        id: createId(),
        userId: req.user?.id || null,
        projectId,
        workspaceId,
        language,
        mode,
        source,
        filePath,
        code,
        review: response,
        score: getScoreFromReview(response),
        createdAt: now()
    };

    if (req.user) {
        const db = read();

        if (projectId) {
            const project = db.projects.find((item) => item.id === projectId && item.userId === req.user.id);
            if (!project) {
                return res.status(404).json({ message: "Project was not found" });
            }
        }

        db.reviews.push(reviewRecord);
        write(db);
        trackUsage(req.user.id, workspaceId, "reviews");
    }

    return res.json({ review: response, record: reviewRecord });
};

module.exports.getStructuredReview = async (req, res) => {
    const {
        code,
        language = "javascript",
        projectId = null,
        workspaceId = null,
        source = "editor",
        filePath = null,
        mode = "file",
        securityMode = false,
        changedFiles = []
    } = req.body;

    if (!code) {
        return res.status(400).json({ message: "Code or diff is required" });
    }

    const structuredReview = await aiService.generateStructuredReview(code, {
        language,
        mode,
        securityMode,
        changedFiles
    });

    const reviewRecord = {
        id: createId(),
        userId: req.user.id,
        projectId,
        workspaceId,
        language,
        mode,
        source,
        filePath,
        code,
        review: structuredReview.summary,
        structuredReview,
        score: structuredReview.scores?.overall ?? (typeof structuredReview.riskScore === "number" ? Math.max(0, 100 - structuredReview.riskScore) : null),
        scores: structuredReview.scores || null,
        testCoverageRecommendation: structuredReview.testCoverageRecommendation || null,
        createdAt: now()
    };

    const db = read();

    if (projectId) {
        const project = db.projects.find((item) => item.id === projectId && item.userId === req.user.id);
        if (!project) {
            return res.status(404).json({ message: "Project was not found" });
        }
    }

    db.reviews.push(reviewRecord);
    write(db);
    trackUsage(req.user.id, workspaceId, "reviews");

    return res.json({ structuredReview, record: reviewRecord });
};

module.exports.generateFix = async (req, res) => {
    const { code, finding, language = "javascript" } = req.body;

    if (!code || !finding) {
        return res.status(400).json({ message: "Code and finding are required" });
    }

    const fix = await aiService.generateFix(code, finding, { language });

    return res.json({ fix });
};

module.exports.generateTests = async (req, res) => {
    const { code, language = "javascript", framework = "best-fit", projectId = null, workspaceId = null, filePath = null } = req.body;

    if (!code) {
        return res.status(400).json({ message: "Code is required" });
    }

    const tests = await aiService.generateTests(code, { language, framework });

    if (projectId) {
        const db = read();
        const project = db.projects.find((item) => item.id === projectId && item.userId === req.user.id);

        if (!project) {
            return res.status(404).json({ message: "Project was not found" });
        }

        db.reviews.push({
            id: createId(),
            userId: req.user.id,
            projectId,
            workspaceId,
            language,
            mode: "testing",
            source: "testing-assistant",
            filePath,
            code,
            review: `Generated ${tests.framework} tests`,
            testing: tests,
            createdAt: now()
        });
        write(db);
        trackUsage(req.user.id, workspaceId, "tests");
    }

    return res.json({ tests });
};

module.exports.batchReview = async (req, res) => {
    const {
        files = [],
        language = "javascript",
        projectId = null,
        workspaceId = null,
        source = "github-batch"
    } = req.body;

    const reviewFiles = Array.isArray(files)
        ? files.filter((file) => file?.code && file?.path).slice(0, 8)
        : [];

    if (!reviewFiles.length) {
        return res.status(400).json({ message: "At least one file with path and code is required" });
    }

    const db = read();

    if (projectId) {
        const project = db.projects.find((item) => item.id === projectId && item.userId === req.user.id);
        if (!project) {
            return res.status(404).json({ message: "Project was not found" });
        }
    }

    const combinedCode = reviewFiles
        .map((file) => `// FILE: ${file.path}\n${file.code}`)
        .join("\n\n/* ---- NEXT FILE ---- */\n\n");
    const changedFiles = reviewFiles.map((file) => ({
        path: file.path,
        additions: 0,
        deletions: 0,
        risk: "unknown",
        notes: "Batch selected file"
    }));
    const structuredReview = await aiService.generateStructuredReview(combinedCode, {
        language,
        mode: "batch",
        securityMode: Boolean(req.body.securityMode),
        changedFiles
    });
    const reviewRecord = {
        id: createId(),
        userId: req.user.id,
        projectId,
        workspaceId,
        language,
        mode: "batch",
        source,
        filePath: `${reviewFiles.length} selected files`,
        code: combinedCode,
        review: structuredReview.summary,
        structuredReview,
        score: structuredReview.scores?.overall ?? (typeof structuredReview.riskScore === "number" ? Math.max(0, 100 - structuredReview.riskScore) : null),
        scores: structuredReview.scores || null,
        testCoverageRecommendation: structuredReview.testCoverageRecommendation || null,
        createdAt: now()
    };

    db.reviews.push(reviewRecord);

    write(db);
    trackUsage(req.user.id, workspaceId, "reviews", 1);

    return res.json({
        batch: {
            fileCount: reviewFiles.length,
            averageScore: reviewRecord.score,
            results: reviewFiles.map((file) => ({
                path: file.path,
                structuredReview,
                record: reviewRecord
            }))
        }
    });
};
