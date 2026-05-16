const db = require('../config/db');

// ─── POST A JOB (Recruiter) ───────────────────────────────────────
exports.createJob = async (req, res) => {
  try {
    const recruiterId = req.user.id;

    // Only approved recruiters can post
    const [[recruiter]] = await db.query(
      'SELECT company_id, status FROM Recruiters WHERE recruiter_id=?',
      [recruiterId]
    );
    if (recruiter.status !== 'Approved')
      return res.status(403).json({ message: 'Only approved recruiters can post jobs' });

    const {
      role, package: pkg, deadline, offer_type,
      // Eligibility
      min_cgpa, max_backlogs, already_placed_allowed, departments,
      // Skills
      skills
    } = req.body;

    // Insert job
    const [jobResult] = await db.query(
      `INSERT INTO JobOpenings
        (company_id, recruiter_id, role, package, eligibility_cgpa, deadline, offer_type)
       VALUES (?,?,?,?,?,?,?)`,
      [recruiter.company_id, recruiterId, role, pkg, min_cgpa, deadline, offer_type]
    );
    const job_id = jobResult.insertId;

    // Insert eligibility rule
    const [ruleResult] = await db.query(
      `INSERT INTO EligibilityRules
        (job_id, min_cgpa, max_backlogs, already_placed_allowed)
       VALUES (?,?,?,?)`,
      [job_id, min_cgpa, max_backlogs ?? 0, already_placed_allowed ?? false]
    );
    const rule_id = ruleResult.insertId;

    // Insert eligible departments
    if (departments && departments.length > 0) {
      const deptValues = departments.map(d => [rule_id, d]);
      await db.query(
        'INSERT INTO EligibilityDepartments (rule_id, department_name) VALUES ?',
        [deptValues]
      );
    }

    // Insert required skills
    if (skills && skills.length > 0) {
      const skillValues = skills.map(s => [job_id, s.skill_name, s.is_mandatory ?? true]);
      await db.query(
        'INSERT INTO JobSkillsRequired (job_id, skill_name, is_mandatory) VALUES ?',
        [skillValues]
      );
    }

    res.status(201).json({ message: 'Job posted successfully', job_id });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── GET ALL OPEN JOBS (Student / Public) ────────────────────────
exports.getAllJobs = async (req, res) => {
  try {
    const { offer_type, department, min_package } = req.query;

    let query = `
      SELECT j.job_id, j.role, j.package, j.deadline,
             j.offer_type, j.status,
             c.name AS company_name, c.sector, c.work_location,
             r.min_cgpa, r.max_backlogs, r.already_placed_allowed
      FROM JobOpenings j
      LEFT JOIN Companies c ON j.company_id = c.company_id
      LEFT JOIN EligibilityRules r ON j.job_id = r.job_id
      WHERE j.status = 'Open'
    `;
    const params = [];

    if (offer_type)   { query += ' AND j.offer_type = ?';  params.push(offer_type); }
    if (min_package)  { query += ' AND j.package >= ?';    params.push(min_package); }

    const [jobs] = await db.query(query, params);

    // Attach skills and departments to each job
    for (const job of jobs) {
      const [skills] = await db.query(
        'SELECT skill_name, is_mandatory FROM JobSkillsRequired WHERE job_id=?',
        [job.job_id]
      );
      const [depts] = await db.query(
        `SELECT ed.department_name
         FROM EligibilityDepartments ed
         JOIN EligibilityRules er ON ed.rule_id = er.rule_id
         WHERE er.job_id=?`,
        [job.job_id]
      );
      job.required_skills = skills;
      job.eligible_departments = depts.map(d => d.department_name);
    }

    res.json({ count: jobs.length, jobs });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── GET SINGLE JOB ───────────────────────────────────────────────
exports.getJobById = async (req, res) => {
  try {
    const { id } = req.params;

    const [[job]] = await db.query(
      `SELECT j.*, c.name AS company_name, c.sector,
              c.work_location, c.website,
              r.min_cgpa, r.max_backlogs, r.already_placed_allowed
       FROM JobOpenings j
       LEFT JOIN Companies c ON j.company_id = c.company_id
       LEFT JOIN EligibilityRules r ON j.job_id = r.job_id
       WHERE j.job_id = ?`,
      [id]
    );
    if (!job) return res.status(404).json({ message: 'Job not found' });

    const [skills] = await db.query(
      'SELECT skill_name, is_mandatory FROM JobSkillsRequired WHERE job_id=?', [id]
    );
    const [depts] = await db.query(
      `SELECT ed.department_name
       FROM EligibilityDepartments ed
       JOIN EligibilityRules er ON ed.rule_id = er.rule_id
       WHERE er.job_id=?`,
      [id]
    );
    job.required_skills = skills;
    job.eligible_departments = depts.map(d => d.department_name);

    res.json(job);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── CHECK ELIGIBILITY (Student) ─────────────────────────────────
exports.checkEligibility = async (req, res) => {
  try {
    const studentId = req.user.id;
    const { id: job_id } = req.params;

    const [[student]] = await db.query(
      'SELECT cgpa, active_backlogs, department FROM Students WHERE student_id=?',
      [studentId]
    );
    const [[rule]] = await db.query(
      'SELECT * FROM EligibilityRules WHERE job_id=?', [job_id]
    );
    if (!rule) return res.status(404).json({ message: 'Eligibility rules not found' });

    const [depts] = await db.query(
      'SELECT department_name FROM EligibilityDepartments WHERE rule_id=?',
      [rule.rule_id]
    );
    const allowedDepts = depts.map(d => d.department_name);

    // Check already placed
    const [[placed]] = await db.query(
      `SELECT app_id FROM Applications
       WHERE student_id=? AND status='Hired'`,
      [studentId]
    );

    const reasons = [];
    if (student.cgpa < rule.min_cgpa)
      reasons.push(`CGPA ${student.cgpa} is below required ${rule.min_cgpa}`);
    if (student.active_backlogs > rule.max_backlogs)
      reasons.push(`Active backlogs ${student.active_backlogs} exceed allowed ${rule.max_backlogs}`);
    if (allowedDepts.length > 0 && !allowedDepts.includes(student.department))
      reasons.push(`Your department (${student.department}) is not eligible`);
    if (placed && !rule.already_placed_allowed)
      reasons.push('Already placed students are not allowed');

    if (reasons.length > 0)
      return res.json({ eligible: false, reasons });

    res.json({ eligible: true, message: 'You are eligible to apply!' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── UPDATE JOB STATUS (Recruiter / Admin) ────────────────────────
exports.updateJobStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['Open','Closed','Filled'].includes(status))
      return res.status(400).json({ message: 'Invalid status' });

    // Recruiter can only update their own jobs
    if (req.user.role === 'recruiter') {
      const [[job]] = await db.query(
        'SELECT * FROM JobOpenings WHERE job_id=? AND recruiter_id=?',
        [id, req.user.id]
      );
      if (!job) return res.status(403).json({ message: 'Not your job posting' });
    }

    await db.query('UPDATE JobOpenings SET status=? WHERE job_id=?', [status, id]);
    res.json({ message: `Job status updated to ${status}` });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── GET MY POSTED JOBS (Recruiter) ──────────────────────────────
exports.getMyJobs = async (req, res) => {
  try {
    const recruiterId = req.user.id;

    const [jobs] = await db.query(
      `SELECT j.job_id, j.role, j.package, j.deadline,
              j.offer_type, j.status,
              c.name AS company_name,
              COUNT(a.app_id) AS total_applications
       FROM JobOpenings j
       LEFT JOIN Companies c  ON j.company_id = c.company_id
       LEFT JOIN Applications a ON j.job_id = a.job_id
       WHERE j.recruiter_id = ?
       GROUP BY j.job_id`,
      [recruiterId]
    );
    res.json({ count: jobs.length, jobs });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};