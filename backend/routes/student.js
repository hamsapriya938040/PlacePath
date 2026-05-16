const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/studentController');
const auth       = require('../middleware/auth');

// Student — own profile
router.get   ('/me',              auth(['student']),              controller.getMyProfile);
router.put   ('/me',              auth(['student']),              controller.updateMyProfile);

// Student — skills
router.post  ('/me/skills',       auth(['student']),              controller.addSkill);
router.put   ('/me/skills/:skill_id', auth(['student']),          controller.updateSkill);
router.delete('/me/skills/:skill_id', auth(['student']),          controller.deleteSkill);

// Admin — view all students with filters
router.get   ('/',                auth(['admin']),                controller.getAllStudents);

// Admin + Recruiter — view one student
router.get   ('/:id',             auth(['admin','recruiter']),    controller.getStudentById);

module.exports = router;