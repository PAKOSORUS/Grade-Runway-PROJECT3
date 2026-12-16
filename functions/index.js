// Backend Service entry point. Each callable only wraps a handler from lib/ so
// handlers can be tested against the Firestore emulator without HTTP.
const { onCall } = require("firebase-functions/v2/https");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { setGlobalOptions } = require("firebase-functions/v2");
const { defineSecret } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const accounts = require("./lib/accounts");
const learners = require("./lib/learners");
const history = require("./lib/history");
const chat = require("./lib/chat");
const policy = require("./lib/policy");
const thresholds = require("./lib/thresholds");
const risk = require("./lib/risk");
const situation = require("./lib/situation");
const sync = require("./lib/sync");
const register = require("./lib/register");
const courses = require("./lib/courses");
const catalog = require("./lib/catalog");
const aiGateway = require("./lib/ai-gateway");
const channels = require("./lib/channels");
const moderation = require("./lib/moderation");

// Cost control: at most 5 instances per function.
setGlobalOptions({ maxInstances: 5 });

// Secret Manager: set with `firebase functions:secrets:set OPENROUTER_API_KEY`; locally the
// emulator reads functions/.secret.local. Bound only to the AI callables below.
const OPENROUTER_API_KEY = defineSecret("OPENROUTER_API_KEY");

initializeApp();
const db = getFirestore();

const wrap = (handler) => onCall((request) => handler(db, request.auth, request.data));

exports.getLearnerProfile = wrap(learners.getLearnerProfile);
exports.listMyLearners = wrap(learners.listMyLearners);
exports.listChangeAudits = wrap(history.listChangeAudits);
exports.getSystemPolicy = wrap(policy.getSystemPolicy);
exports.setSystemPolicy = wrap(policy.setSystemPolicy);
exports.listThresholds = wrap(thresholds.listThresholds);
exports.setThreshold = wrap(thresholds.setThreshold);
// Manual trigger for OP-07; the sync job will call risk.assessAll directly.
exports.runRiskAssessment = wrap(risk.runRiskAssessment);
exports.importLearningData = wrap(sync.importLearningData);
exports.listSyncRuns = wrap(sync.listSyncRuns);
exports.getLearnerSituation = wrap(situation.getLearnerSituation);
exports.getLearnerHistory = wrap(situation.getLearnerHistory);
exports.sendMessage =wrap(chat.sendMessage);
exports.resubmitMessage = wrap(chat.resubmitMessage);
exports.listApprovedMessages = wrap(chat.listApprovedMessages);
exports.listMyMessages = wrap(chat.listMyMessages);
exports.listReviewQueue = wrap(chat.listReviewQueue);
exports.lockMessage = wrap(chat.lockMessage);
exports.decideMessage = wrap(chat.decideMessage);
exports.releaseLock = wrap(chat.releaseLock);
exports.saveAiSummary = wrap(chat.saveAiSummary);
// releaseExpiredLocks is internal; a scheduler will call it in phase 5.
exports.listMyCourses = wrap(courses.listMyCourses);
exports.saveMyCourse = wrap(courses.saveMyCourse);
exports.deleteMyCourse = wrap(courses.deleteMyCourse);
exports.listCourseCatalog = wrap(catalog.listCourseCatalog);
exports.saveCatalogCourse = wrap(catalog.saveCatalogCourse);
exports.setCatalogCourseStatus = wrap(catalog.setCatalogCourseStatus);
exports.listChannels = wrap(channels.listChannels);
exports.sendChannelMessage = wrap(channels.sendChannelMessage);
exports.listChannelMessages = wrap(channels.listChannelMessages);
exports.reportChannelMessage = wrap(channels.reportChannelMessage);
exports.listChannelModeration = wrap(channels.listChannelModeration);
exports.reviewChannelMessage = wrap(channels.reviewChannelMessage);

// AI Gateway: the only code that calls the AI service. .value() is read per call.
const aiDeps = { fetch: (...args) => fetch(...args), apiKey: () => OPENROUTER_API_KEY.value() };
const wrapAi = (handler) =>
  onCall({ secrets: [OPENROUTER_API_KEY], timeoutSeconds: 60 }, (request) => handler(db, request.auth, request.data, aiDeps));
exports.askRunwayCoach = wrapAi(aiGateway.askRunwayCoach);
exports.analyzeNegative = wrapAi(aiGateway.analyzeNegative);
exports.summarizeMessage = wrapAi(aiGateway.summarizeMessage);
exports.generateQuiz = wrapAi(aiGateway.generateQuiz);

// Channel post-moderation: runs once for every new channel message (after it is already visible).
// The Firestore trigger must live in the same region family as the Firestore database; if a deploy
// complains about the location, set `region` here to the database's region.
exports.moderateChannelMessage = onDocumentCreated(
  { document: "channelMessages/{messageId}", secrets: [OPENROUTER_API_KEY], timeoutSeconds: 60, retry: false },
  (event) => moderation.moderateChannelMessage(db, event.params.messageId, aiDeps)
);

exports.registerSelf = wrap(register.registerSelf);
exports.getMyProfile = wrap(register.getMyProfile);
exports.upsertUser = wrap(accounts.upsertUser);
exports.setUserStatus = wrap(accounts.setUserStatus);
exports.assignLearner = wrap(accounts.assignLearner);
exports.listAssignments = wrap(accounts.listAssignments);
exports.unassignLearner = wrap(accounts.unassignLearner);
exports.transferLearner = wrap(accounts.transferLearner);
