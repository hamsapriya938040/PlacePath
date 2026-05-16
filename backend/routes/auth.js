const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/authController');

router.post('/student/register',   controller.registerStudent);
router.post('/student/login',      controller.loginStudent);
router.post('/recruiter/register', controller.registerRecruiter);
router.post('/recruiter/login',    controller.loginRecruiter);
router.post('/admin/login',        controller.loginAdmin);

module.exports = router;