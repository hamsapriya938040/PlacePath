const db = require('../config/db');

// ─── APPLY FOR A JOB (Student) ────────────────────────────────────
exports.applyJob = async (req, res) => {
  try {
    const studentId = req.user.id;
    const { job_id } = req.body;

    // Check job exists and is open
    const [[job]] = await db.query(
      'SELECT * FROM JobOpenings WHERE job_id=? AND status="Open"',
      [job_id]
    );
    if (!job) return res.status(404).json({ message: 'Job not found or not open' });

    // Check already applied
    const [[existing]] = await db.query(
      'SELECT * FROM Applications WHERE student_id=? AND job_id=?',
      [studentId, job_id]
    );
    if (existing) return res.status(400).json({ message: 'Already applied for this job' });

    // Auto eligibility check
    const [[student]] = await db.query(
      'SELECT cgpa, active_backlogs, department FROM Students WHERE student_id=?',
      [studentId]
    );
    const [[rule]] = await db.query(
      'SELECT * FROM EligibilityRules WHERE job_id=?', [job_id]
    );

    if (rule) {
      const [depts] = await db.query(
        'SELECT department_name FROM EligibilityDepartments WHERE rule_id=?',
        [rule.rule_id]
      );
      const allowedDepts = depts.map(d => d.department_name);

      const [[placed]] = await db.query(
        'SELECT app_id FROM Applications WHERE student_id=? AND status="Hired"',
        [studentId]
      );

      const reasons = [];
      if (student.cgpa < rule.min_cgpa)
        reasons.push(`CGPA ${student.cgpa} below required ${rule.min_cgpa}`);
      if (student.active_backlogs > rule.max_backlogs)
        reasons.push(`Backlogs ${student.active_backlogs} exceed allowed ${rule.max_backlogs}`);
      if (allowedDepts.length > 0 && !allowedDepts.includes(student.department))
        reasons.push(`Department ${student.department} not eligible`);
      if (placed && !rule.already_placed_allowed)
        reasons.push('Already placed students not allowed');

      if (reasons.length > 0)
        return res.status(403).json({ eligible: false, reasons });
    }

    // Create application
    const [result] = await db.query(
      `INSERT INTO Applications (student_id, job_id, applied_date, status)
       VALUES (?, ?, CURDATE(), 'Applied')`,
      [studentId, job_id]
    );
    res.status(201).json({ message: 'Application submitted', app_id: result.insertId });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── GET MY APPLICATIONS (Student) ───────────────────────────────
exports.getMyApplications = async (req, res) => {
  try {
    const studentId = req.user.id;

    const [applications] = await db.query(
      `SELECT a.app_id, a.applied_date, a.status, a.last_updated,
              a.offer_letter_url,
              j.job_id, j.role, j.package, j.offer_type, j.deadline,
              c.name AS company_name, c.sector, c.work_location
       FROM Applications a
       JOIN JobOpenings j ON a.job_id   = j.job_id
       JOIN Companies   c ON j.company_id = c.company_id
       WHERE a.student_id = ?
       ORDER BY a.applied_date DESC`,
      [studentId]
    );

    // Attach interview rounds for each application
    for (const app of applications) {
      const [rounds] = await db.query(
        `SELECT round_id, round_number, round_type,
                scheduled_at, result, feedback
         FROM InterviewRounds WHERE app_id=?
         ORDER BY round_number`,
        [app.app_id]
      );
      app.interview_rounds = rounds;
    }

    res.json({ count: applications.length, applications });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── GET ALL APPLICATIONS FOR A JOB (Recruiter) ───────────────────
exports.getApplicationsByJob = async (req, res) => {
  try {
    const recruiterId = req.user.id;
    const { job_id }  = req.params;

    // Verify job belongs to this recruiter
    const [[job]] = await db.query(
      'SELECT * FROM JobOpenings WHERE job_id=? AND recruiter_id=?',
      [job_id, recruiterId]
    );
    if (!job) return res.status(403).json({ message: 'Not your job posting' });

    const [applications] = await db.query(
      `SELECT a.app_id, a.applied_date, a.status, a.last_updated,
              s.student_id, s.name, s.email, s.usn,
              s.department, s.cgpa, s.active_backlogs,
              s.profile_completeness_percent
       FROM Applications a
       JOIN Students s ON a.student_id = s.student_id
       WHERE a.job_id = ?
       ORDER BY s.cgpa DESC`,
      [job_id]
    );

    // Attach skills for each student
    for (const app of applications) {
      const [skills] = await db.query(
        'SELECT skill_name, proficiency_level FROM StudentSkills WHERE student_id=?',
        [app.student_id]
      );
      app.skills = skills;
    }

    res.json({ count: applications.length, applications });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── UPDATE APPLICATION STATUS (Recruiter) ────────────────────────
exports.updateApplicationStatus = async (req, res) => {
  try {
    const recruiterId = req.user.id;
    const { app_id }  = req.params;
    const { status, offer_letter_url } = req.body;

    if (!['Shortlisted','Rejected','Hired'].includes(status))
      return res.status(400).json({ message: 'Invalid status' });

    // Verify this application belongs to recruiter's job
    const [[app]] = await db.query(
      `SELECT a.app_id FROM Applications a
       JOIN JobOpenings j ON a.job_id = j.job_id
       WHERE a.app_id=? AND j.recruiter_id=?`,
      [app_id, recruiterId]
    );
    if (!app) return res.status(403).json({ message: 'Not authorized' });

    await db.query(
      `UPDATE Applications SET status=?, offer_letter_url=?
       WHERE app_id=?`,
      [status, offer_letter_url ?? null, app_id]
    );

    // If hired, auto close job if all positions filled (optional logic)
    res.json({ message: `Application ${status}` });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── GET ALL APPLICATIONS (Admin) ─────────────────────────────────
exports.getAllApplications = async (req, res) => {
  try {
    const { status, department, batch_year } = req.query;

    let query = `
      SELECT a.app_id, a.applied_date, a.status, a.last_updated,
             s.name AS student_name, s.usn, s.department, s.batch_year,
             j.role, c.name AS company_name, j.offer_type
      FROM Applications a
      JOIN Students    s ON a.student_id  = s.student_id
      JOIN JobOpenings j ON a.job_id      = j.job_id
      JOIN Companies   c ON j.company_id  = c.company_id
      WHERE 1=1
    `;
    const params = [];

    if (status)      { query += ' AND a.status = ?';      params.push(status); }
    if (department)  { query += ' AND s.department = ?';  params.push(department); }
    if (batch_year)  { query += ' AND s.batch_year = ?';  params.push(batch_year); }

    query += ' ORDER BY a.applied_date DESC';

    const [applications] = await db.query(query, params);
    res.json({ count: applications.length, applications });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── ADD INTERVIEW ROUND (Recruiter) ─────────────────────────────
exports.addInterviewRound = async (req, res) => {
  try {
    const recruiterId = req.user.id;
    const { app_id }  = req.params;
    const { round_number, round_type, scheduled_at } = req.body;

    // Verify app belongs to recruiter's job
    const [[app]] = await db.query(
      `SELECT a.app_id FROM Applications a
       JOIN JobOpenings j ON a.job_id = j.job_id
       WHERE a.app_id=? AND j.recruiter_id=?`,
      [app_id, recruiterId]
    );
    if (!app) return res.status(403).json({ message: 'Not authorized' });

    const [result] = await db.query(
      `INSERT INTO InterviewRounds
        (app_id, round_number, round_type, scheduled_at, result)
       VALUES (?,?,?,?,'Pending')`,
      [app_id, round_number, round_type, scheduled_at]
    );
    res.status(201).json({ message: 'Interview round added', round_id: result.insertId });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── UPDATE INTERVIEW ROUND RESULT (Recruiter) ───────────────────
exports.updateInterviewRound = async (req, res) => {
  try {
    const recruiterId = req.user.id;
    const { round_id } = req.params;
    const { result, feedback } = req.body;

    if (!['Pass','Fail','Pending'].includes(result))
      return res.status(400).json({ message: 'Result must be Pass, Fail or Pending' });

    // Verify round belongs to recruiter's job
    const [[round]] = await db.query(
      `SELECT ir.round_id FROM InterviewRounds ir
       JOIN Applications a  ON ir.app_id   = a.app_id
       JOIN JobOpenings  j  ON a.job_id    = j.job_id
       WHERE ir.round_id=? AND j.recruiter_id=?`,
      [round_id, recruiterId]
    );
    if (!round) return res.status(403).json({ message: 'Not authorized' });

    await db.query(
      'UPDATE InterviewRounds SET result=?, feedback=? WHERE round_id=?',
      [result, feedback ?? null, round_id]
    );
    res.json({ message: 'Interview round updated' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── GET INTERVIEW ROUNDS FOR AN APPLICATION ──────────────────────
exports.getInterviewRounds = async (req, res) => {
  try {
    const { app_id } = req.params;

    // Students can only see their own
    if (req.user.role === 'student') {
      const [[app]] = await db.query(
        'SELECT * FROM Applications WHERE app_id=? AND student_id=?',
        [app_id, req.user.id]
      );
      if (!app) return res.status(403).json({ message: 'Not your application' });
    }

    const [rounds] = await db.query(
      `SELECT round_id, round_number, round_type,
              scheduled_at, result, feedback
       FROM InterviewRounds WHERE app_id=?
       ORDER BY round_number`,
      [app_id]
    );
    res.json({ rounds });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};