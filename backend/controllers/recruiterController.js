const db = require('../config/db');

// ─── GET MY PROFILE (Recruiter) ──────────────────────────────────
exports.getMyProfile = async (req, res) => {
  try {
    const recruiterId = req.user.id;

    const [[recruiter]] = await db.query(
      `SELECT r.recruiter_id, r.name, r.email, r.phone,
              r.designation, r.status,
              c.company_id, c.name AS company_name,
              c.sector, c.work_location, c.website
       FROM Recruiters r
       LEFT JOIN Companies c ON r.company_id = c.company_id
       WHERE r.recruiter_id = ?`,
      [recruiterId]
    );
    if (!recruiter) return res.status(404).json({ message: 'Recruiter not found' });
    res.json(recruiter);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── UPDATE MY PROFILE (Recruiter) ───────────────────────────────
exports.updateMyProfile = async (req, res) => {
  try {
    const recruiterId = req.user.id;
    const { phone, designation, sector, work_location, website } = req.body;

    const [[recruiter]] = await db.query(
      'SELECT company_id FROM Recruiters WHERE recruiter_id = ?',
      [recruiterId]
    );

    await db.query(
      'UPDATE Recruiters SET phone=?, designation=? WHERE recruiter_id=?',
      [phone, designation, recruiterId]
    );
    await db.query(
      'UPDATE Companies SET sector=?, work_location=?, website=? WHERE company_id=?',
      [sector, work_location, website, recruiter.company_id]
    );
    res.json({ message: 'Profile updated' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── GET ALL RECRUITERS (Admin) ───────────────────────────────────
exports.getAllRecruiters = async (req, res) => {
  try {
    const { status } = req.query;
    let query = `
      SELECT r.recruiter_id, r.name, r.email, r.phone,
             r.designation, r.status,
             c.name AS company_name, c.sector
      FROM Recruiters r
      LEFT JOIN Companies c ON r.company_id = c.company_id
      WHERE 1=1
    `;
    const params = [];
    if (status) { query += ' AND r.status = ?'; params.push(status); }

    const [recruiters] = await db.query(query, params);
    res.json({ count: recruiters.length, recruiters });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── APPROVE / REJECT RECRUITER (Admin) ──────────────────────────
exports.updateRecruiterStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['Approved', 'Rejected'].includes(status))
      return res.status(400).json({ message: 'Status must be Approved or Rejected' });

    const [[recruiter]] = await db.query(
      'SELECT * FROM Recruiters WHERE recruiter_id = ?', [id]
    );
    if (!recruiter) return res.status(404).json({ message: 'Recruiter not found' });

    await db.query(
      'UPDATE Recruiters SET status=? WHERE recruiter_id=?',
      [status, id]
    );
    res.json({ message: `Recruiter ${status}` });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};