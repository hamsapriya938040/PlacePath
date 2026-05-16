const db = require('../config/db');

// ─── GET MY PROFILE ──────────────────────────────────────────────
exports.getMyProfile = async (req, res) => {
  try {
    const studentId = req.user.id;

    const [[student]] = await db.query(
      `SELECT student_id, usn, name, email, phone, gender,
              department, batch_year, college_name, address,
              cgpa, tenth_percent, twelth_percent, active_backlogs,
              experience, projects, languages_known, links,
              preferences, profile_completeness_percent
       FROM Students WHERE student_id = ?`,
      [studentId]
    );
    if (!student) return res.status(404).json({ message: 'Student not found' });

    const [skills] = await db.query(
      'SELECT skill_id, skill_name, proficiency_level FROM StudentSkills WHERE student_id = ?',
      [studentId]
    );

    res.json({ ...student, skills });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── UPDATE MY PROFILE ───────────────────────────────────────────
exports.updateMyProfile = async (req, res) => {
  try {
    const studentId = req.user.id;
    const {
      phone, gender, department, batch_year, college_name,
      address, cgpa, tenth_percent, twelth_percent,
      active_backlogs, experience, projects,
      languages_known, links, preferences
    } = req.body;

    // Calculate profile completeness
    const fields = [
      phone, gender, department, batch_year, college_name,
      address, cgpa, tenth_percent, twelth_percent,
      experience, projects, languages_known, links
    ];
    const filled  = fields.filter(f => f !== undefined && f !== null && f !== '').length;
    const percent = Math.round((filled / fields.length) * 100);

    await db.query(
      `UPDATE Students SET
        phone=?, gender=?, department=?, batch_year=?,
        college_name=?, address=?, cgpa=?, tenth_percent=?,
        twelth_percent=?, active_backlogs=?, experience=?,
        projects=?, languages_known=?, links=?, preferences=?,
        profile_completeness_percent=?
       WHERE student_id=?`,
      [
        phone, gender, department, batch_year, college_name,
        address, cgpa, tenth_percent, twelth_percent,
        active_backlogs ?? 0, experience, projects,
        languages_known, links, preferences,
        percent, studentId
      ]
    );
    res.json({ message: 'Profile updated', profile_completeness_percent: percent });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── ADD SKILL ───────────────────────────────────────────────────
exports.addSkill = async (req, res) => {
  try {
    const studentId = req.user.id;
    const { skill_name, proficiency_level } = req.body;

    if (!skill_name) return res.status(400).json({ message: 'skill_name is required' });

    const [result] = await db.query(
      'INSERT INTO StudentSkills (student_id, skill_name, proficiency_level) VALUES (?,?,?)',
      [studentId, skill_name, proficiency_level]
    );
    res.status(201).json({ message: 'Skill added', skill_id: result.insertId });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── UPDATE SKILL ────────────────────────────────────────────────
exports.updateSkill = async (req, res) => {
  try {
    const studentId = req.user.id;
    const { skill_id } = req.params;
    const { skill_name, proficiency_level } = req.body;

    const [[skill]] = await db.query(
      'SELECT * FROM StudentSkills WHERE skill_id=? AND student_id=?',
      [skill_id, studentId]
    );
    if (!skill) return res.status(404).json({ message: 'Skill not found' });

    await db.query(
      'UPDATE StudentSkills SET skill_name=?, proficiency_level=? WHERE skill_id=?',
      [skill_name, proficiency_level, skill_id]
    );
    res.json({ message: 'Skill updated' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── DELETE SKILL ────────────────────────────────────────────────
exports.deleteSkill = async (req, res) => {
  try {
    const studentId = req.user.id;
    const { skill_id } = req.params;

    const [[skill]] = await db.query(
      'SELECT * FROM StudentSkills WHERE skill_id=? AND student_id=?',
      [skill_id, studentId]
    );
    if (!skill) return res.status(404).json({ message: 'Skill not found or not yours' });

    await db.query('DELETE FROM StudentSkills WHERE skill_id=?', [skill_id]);
    res.json({ message: 'Skill deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── GET ALL STUDENTS (Admin only) ───────────────────────────────
exports.getAllStudents = async (req, res) => {
  try {
    const { department, batch_year, min_cgpa, placed } = req.query;

    let query = `
      SELECT s.student_id, s.usn, s.name, s.email, s.department,
             s.batch_year, s.cgpa, s.active_backlogs,
             s.profile_completeness_percent,
             CASE WHEN a.student_id IS NOT NULL THEN 'Placed' ELSE 'Not Placed' END AS placement_status
      FROM Students s
      LEFT JOIN Applications a
        ON s.student_id = a.student_id AND a.status = 'Hired'
      WHERE 1=1
    `;
    const params = [];

    if (department) { query += ' AND s.department = ?';   params.push(department); }
    if (batch_year) { query += ' AND s.batch_year = ?';   params.push(batch_year); }
    if (min_cgpa)   { query += ' AND s.cgpa >= ?';        params.push(min_cgpa); }
    if (placed === 'true')  query += ' AND a.student_id IS NOT NULL';
    if (placed === 'false') query += ' AND a.student_id IS NULL';

    const [students] = await db.query(query, params);
    res.json({ count: students.length, students });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── GET SINGLE STUDENT (Admin/Recruiter) ────────────────────────
exports.getStudentById = async (req, res) => {
  try {
    const { id } = req.params;

    const [[student]] = await db.query(
      `SELECT student_id, usn, name, email, phone, gender,
              department, batch_year, college_name, cgpa,
              tenth_percent, twelth_percent, active_backlogs,
              experience, projects, languages_known, links,
              profile_completeness_percent
       FROM Students WHERE student_id = ?`,
      [id]
    );
    if (!student) return res.status(404).json({ message: 'Student not found' });

    const [skills] = await db.query(
      'SELECT skill_name, proficiency_level FROM StudentSkills WHERE student_id = ?',
      [id]
    );

    res.json({ ...student, skills });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};