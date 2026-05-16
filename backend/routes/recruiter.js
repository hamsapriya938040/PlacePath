const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/recruiterController');
const auth       = require('../middleware/auth');

// Recruiter — own profile
router.get('/me',     auth(['recruiter']), controller.getMyProfile);
router.put('/me',     auth(['recruiter']), controller.updateMyProfile);

// Admin — manage recruiters
router.get('/',       auth(['admin']),     controller.getAllRecruiters);
router.patch('/:id/status', auth(['admin']), controller.updateRecruiterStatus);

module.exports = router;