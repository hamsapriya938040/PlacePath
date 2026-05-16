const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/applicationController');
const auth       = require('../middleware/auth');

// Student
router.post  ('/',                              auth(['student']),            controller.applyJob);
router.get   ('/my',                            auth(['student']),            controller.getMyApplications);

// Recruiter
router.get   ('/job/:job_id',                   auth(['recruiter']),          controller.getApplicationsByJob);
router.patch ('/:app_id/status',                auth(['recruiter']),          controller.updateApplicationStatus);
router.post  ('/:app_id/rounds',                auth(['recruiter']),          controller.addInterviewRound);
router.patch ('/rounds/:round_id',              auth(['recruiter']),          controller.updateInterviewRound);

// Student + Recruiter + Admin
router.get   ('/:app_id/rounds',                auth(['student','recruiter','admin']), controller.getInterviewRounds);

// Admin
router.get   ('/',                              auth(['admin']),              controller.getAllApplications);

module.exports = router;