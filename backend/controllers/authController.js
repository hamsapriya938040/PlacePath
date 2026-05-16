const db      = require('../config/db');
const bcrypt  = require('bcrypt');
const jwt     = require('jsonwebtoken');

const generateToken = (id, role) =>
  jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: '7d' });

// ─── STUDENT REGISTER ───────────────────────────────────────────
exports.registerStudent = async (req, res) => {
  try {
    const { usn, name, email, phone, password, gender,
            department, batch_year, college_name, cgpa } = req.body;

    const hash = await bcrypt.hash(password, 10);
    const [result] = await db.query(
      `INSERT INTO Students
        (usn,name,email,phone,password,gender,department,batch_year,college_name,cgpa)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [usn, name, email, phone, hash, gender, department, batch_year, college_name, cgpa]
    );
    res.status(201).json({ message: 'Student registered', student_id: result.insertId });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── STUDENT LOGIN ───────────────────────────────────────────────
exports.loginStudent = async (req, res) => {
  try {
    const { email, password } = req.body;
    const [[student]] = await db.query(
      'SELECT * FROM Students WHERE email = ?', [email]
    );
    if (!student) return res.status(404).json({ message: 'Student not found' });

    const match = await bcrypt.compare(password, student.password);
    if (!match) return res.status(401).json({ message: 'Invalid password' });

    const token = generateToken(student.student_id, 'student');
    res.json({ token, role: 'student', name: student.name, id: student.student_id });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── RECRUITER REGISTER ──────────────────────────────────────────
exports.registerRecruiter = async (req, res) => {
  try {
    const { name, email, phone, password, designation,
            company_name, sector, work_location, website } = req.body;

    // Create company first
    const [compResult] = await db.query(
      `INSERT INTO Companies (name, sector, work_location, website)
       VALUES (?,?,?,?)`,
      [company_name, sector, work_location, website]
    );
    const company_id = compResult.insertId;

    const hash = await bcrypt.hash(password, 10);
    const [result] = await db.query(
      `INSERT INTO Recruiters
        (company_id, name, email, phone, password, designation)
       VALUES (?,?,?,?,?,?)`,
      [company_id, name, email, phone, hash, designation]
    );
    res.status(201).json({
      message: 'Recruiter registered. Awaiting admin approval.',
      recruiter_id: result.insertId
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── RECRUITER LOGIN ─────────────────────────────────────────────
exports.loginRecruiter = async (req, res) => {
  try {
    const { email, password } = req.body;
    const [[recruiter]] = await db.query(
      'SELECT * FROM Recruiters WHERE email = ?', [email]
    );
    if (!recruiter) return res.status(404).json({ message: 'Recruiter not found' });
    if (recruiter.status !== 'Approved')
      return res.status(403).json({ message: `Account is ${recruiter.status}. Contact admin.` });

    const match = await bcrypt.compare(password, recruiter.password);
    if (!match) return res.status(401).json({ message: 'Invalid password' });

    const token = generateToken(recruiter.recruiter_id, 'recruiter');
    res.json({ token, role: 'recruiter', name: recruiter.name, id: recruiter.recruiter_id });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── ADMIN LOGIN ─────────────────────────────────────────────────
exports.loginAdmin = async (req, res) => {
  try {
    const { email, password } = req.body;
    const [[admin]] = await db.query(
      'SELECT * FROM CollegeAdmin WHERE email = ?', [email]
    );
    if (!admin) return res.status(404).json({ message: 'Admin not found' });

    const match = await bcrypt.compare(password, admin.password);
    if (!match) return res.status(401).json({ message: 'Invalid password' });

    const token = generateToken(admin.admin_id, 'admin');
    res.json({ token, role: 'admin', name: admin.name, id: admin.admin_id });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};