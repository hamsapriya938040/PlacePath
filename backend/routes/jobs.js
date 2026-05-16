const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/jobController');
const auth       = require('../middleware/auth');

// Public / Student
router.get('/',                       auth(['student','admin','recruiter']), controller.getAllJobs);
router.get('/:id',                    auth(['student','admin','recruiter']), controller.getJobById);
router.get('/:id/eligibility',        auth(['student']),                    controller.checkEligibility);

// Recruiter
router.post('/',                      auth(['recruiter']),                  controller.createJob);
router.get('/my/postings',            auth(['recruiter']),                  controller.getMyJobs);
router.patch('/:id/status',           auth(['recruiter','admin']),          controller.updateJobStatus);

module.exports = router;