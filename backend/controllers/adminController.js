const db = require('../config/db');

// ─── DASHBOARD OVERVIEW ───────────────────────────────────────────
exports.getDashboard = async (req, res) => {
  try {
    const [[totalStudents]]    = await db.query('SELECT COUNT(*) AS count FROM Students');
    const [[placedStudents]]   = await db.query(
      'SELECT COUNT(DISTINCT student_id) AS count FROM Applications WHERE status="Hired"'
    );
    const [[totalJobs]]        = await db.query('SELECT COUNT(*) AS count FROM JobOpenings');
    const [[openJobs]]         = await db.query(
      'SELECT COUNT(*) AS count FROM JobOpenings WHERE status="Open"'
    );
    const [[totalApplications]]= await db.query('SELECT COUNT(*) AS count FROM Applications');
    const [[pendingRecruiters]]= await db.query(
      'SELECT COUNT(*) AS count FROM Recruiters WHERE status="Pending"'
    );
    const [[totalCompanies]]   = await db.query('SELECT COUNT(*) AS count FROM Companies');

    // Recent applications (last 7 days)
    const [recentApplications] = await db.query(
      `SELECT a.app_id, a.applied_date, a.status,
              s.name AS student_name, s.department,
              j.role, c.name AS company_name
       FROM Applications a
       JOIN Students    s ON a.student_id  = s.student_id
       JOIN JobOpenings j ON a.job_id      = j.job_id
       JOIN Companies   c ON j.company_id  = c.company_id
       WHERE a.applied_date >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
       ORDER BY a.applied_date DESC
       LIMIT 10`
    );

    // Top hiring companies
    const [topCompanies] = await db.query(
      `SELECT c.name AS company_name,
              COUNT(a.app_id) AS total_hired
       FROM Applications a
       JOIN JobOpenings j ON a.job_id     = j.job_id
       JOIN Companies   c ON j.company_id = c.company_id
       WHERE a.status = 'Hired'
       GROUP BY c.company_id
       ORDER BY total_hired DESC
       LIMIT 5`
    );

    res.json({
      overview: {
        total_students:     totalStudents.count,
        placed_students:    placedStudents.count,
        unplaced_students:  totalStudents.count - placedStudents.count,
        placement_percent:  totalStudents.count > 0
          ? ((placedStudents.count / totalStudents.count) * 100).toFixed(1)
          : 0,
        total_jobs:         totalJobs.count,
        open_jobs:          openJobs.count,
        total_applications: totalApplications.count,
        pending_recruiters: pendingRecruiters.count,
        total_companies:    totalCompanies.count,
      },
      recent_applications: recentApplications,
      top_companies:       topCompanies,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── COMPUTE & SAVE PLACEMENT STATS ──────────────────────────────
exports.computePlacementStats = async (req, res) => {
  try {
    const adminId = req.user.id;
    const { department, batch_year } = req.body;

    if (!department || !batch_year)
      return res.status(400).json({ message: 'department and batch_year are required' });

    // Total students in dept + batch
    const [[totRow]] = await db.query(
      `SELECT COUNT(*) AS total FROM Students
       WHERE department=? AND batch_year=?`,
      [department, batch_year]
    );

    // Placed students
    const [[placedRow]] = await db.query(
      `SELECT COUNT(DISTINCT s.student_id) AS placed
       FROM Students s
       JOIN Applications a ON s.student_id = a.student_id
       WHERE s.department=? AND s.batch_year=? AND a.status='Hired'`,
      [department, batch_year]
    );

    // Package stats
    const [[pkgRow]] = await db.query(
      `SELECT AVG(j.package)    AS avg_pkg,
              MAX(j.package)    AS max_pkg,
              MIN(j.package)    AS min_pkg
       FROM Applications a
       JOIN Students    s ON a.student_id  = s.student_id
       JOIN JobOpenings j ON a.job_id      = j.job_id
       WHERE s.department=? AND s.batch_year=? AND a.status='Hired'`,
      [department, batch_year]
    );

    // Median package
    const [pkgList] = await db.query(
      `SELECT j.package
       FROM Applications a
       JOIN Students    s ON a.student_id  = s.student_id
       JOIN JobOpenings j ON a.job_id      = j.job_id
       WHERE s.department=? AND s.batch_year=? AND a.status='Hired'
       ORDER BY j.package`,
      [department, batch_year]
    );
    let median = 0;
    if (pkgList.length > 0) {
      const mid = Math.floor(pkgList.length / 2);
      median = pkgList.length % 2 !== 0
        ? pkgList[mid].package
        : (pkgList[mid - 1].package + pkgList[mid].package) / 2;
    }

    // Gender breakdown
    const [[maleRow]] = await db.query(
      `SELECT COUNT(DISTINCT s.student_id) AS count
       FROM Students s
       JOIN Applications a ON s.student_id = a.student_id
       WHERE s.department=? AND s.batch_year=?
         AND a.status='Hired' AND s.gender='Male'`,
      [department, batch_year]
    );
    const [[femaleRow]] = await db.query(
      `SELECT COUNT(DISTINCT s.student_id) AS count
       FROM Students s
       JOIN Applications a ON s.student_id = a.student_id
       WHERE s.department=? AND s.batch_year=?
         AND a.status='Hired' AND s.gender='Female'`,
      [department, batch_year]
    );

    // Offer type breakdown
    const [[onRow]] = await db.query(
      `SELECT COUNT(*) AS count
       FROM Applications a
       JOIN Students    s ON a.student_id  = s.student_id
       JOIN JobOpenings j ON a.job_id      = j.job_id
       WHERE s.department=? AND s.batch_year=?
         AND a.status='Hired' AND j.offer_type='OnCampus'`,
      [department, batch_year]
    );
    const [[offRow]] = await db.query(
      `SELECT COUNT(*) AS count
       FROM Applications a
       JOIN Students    s ON a.student_id  = s.student_id
       JOIN JobOpenings j ON a.job_id      = j.job_id
       WHERE s.department=? AND s.batch_year=?
         AND a.status='Hired' AND j.offer_type='OffCampus'`,
      [department, batch_year]
    );
    const [[ppoRow]] = await db.query(
      `SELECT COUNT(*) AS count
       FROM Applications a
       JOIN Students    s ON a.student_id  = s.student_id
       JOIN JobOpenings j ON a.job_id      = j.job_id
       WHERE s.department=? AND s.batch_year=?
         AND a.status='Hired' AND j.offer_type='PPO'`,
      [department, batch_year]
    );

    const total    = totRow.total;
    const placed   = placedRow.placed;
    const unplaced = total - placed;

    // Upsert into PlacementStats
    const [[existing]] = await db.query(
      'SELECT stat_id FROM PlacementStats WHERE department=? AND batch_year=?',
      [department, batch_year]
    );

    if (existing) {
      await db.query(
        `UPDATE PlacementStats SET
          admin_id=?, total_students=?, placed_count=?, unplaced_count=?,
          avg_package=?, highest_package=?, lowest_package=?, median_package=?,
          male_placed=?, female_placed=?,
          oncampus_count=?, offcampus_count=?, ppo_count=?
         WHERE department=? AND batch_year=?`,
        [
          adminId, total, placed, unplaced,
          pkgRow.avg_pkg ?? 0, pkgRow.max_pkg ?? 0,
          pkgRow.min_pkg ?? 0, median,
          maleRow.count, femaleRow.count,
          onRow.count, offRow.count, ppoRow.count,
          department, batch_year
        ]
      );
    } else {
      await db.query(
        `INSERT INTO PlacementStats
          (admin_id, department, batch_year, total_students,
           placed_count, unplaced_count, avg_package, highest_package,
           lowest_package, median_package, male_placed, female_placed,
           oncampus_count, offcampus_count, ppo_count)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          adminId, department, batch_year, total,
          placed, unplaced, pkgRow.avg_pkg ?? 0,
          pkgRow.max_pkg ?? 0, pkgRow.min_pkg ?? 0, median,
          maleRow.count, femaleRow.count,
          onRow.count, offRow.count, ppoRow.count
        ]
      );
    }

    res.json({
      message: 'Placement stats computed and saved',
      stats: {
        department, batch_year, total, placed, unplaced,
        avg_package:      pkgRow.avg_pkg ?? 0,
        highest_package:  pkgRow.max_pkg ?? 0,
        lowest_package:   pkgRow.min_pkg ?? 0,
        median_package:   median,
        male_placed:      maleRow.count,
        female_placed:    femaleRow.count,
        oncampus_count:   onRow.count,
        offcampus_count:  offRow.count,
        ppo_count:        ppoRow.count,
      }
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── GET PLACEMENT STATS (with filters) ──────────────────────────
exports.getPlacementStats = async (req, res) => {
  try {
    const { department, batch_year } = req.query;

    let query = 'SELECT * FROM PlacementStats WHERE 1=1';
    const params = [];

    if (department) { query += ' AND department=?';  params.push(department); }
    if (batch_year) { query += ' AND batch_year=?';  params.push(batch_year); }

    query += ' ORDER BY batch_year DESC, department ASC';

    const [stats] = await db.query(query, params);
    res.json({ count: stats.length, stats });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── GET ALL DEPARTMENTS + BATCH YEARS (for filter dropdowns) ─────
exports.getFilterOptions = async (req, res) => {
  try {
    const [departments] = await db.query(
      'SELECT DISTINCT department FROM Students WHERE department IS NOT NULL ORDER BY department'
    );
    const [batchYears] = await db.query(
      'SELECT DISTINCT batch_year FROM Students WHERE batch_year IS NOT NULL ORDER BY batch_year DESC'
    );
    res.json({
      departments: departments.map(d => d.department),
      batch_years: batchYears.map(b => b.batch_year),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── GET DEPT-WISE COMPARISON (for chart) ────────────────────────
exports.getDeptWiseStats = async (req, res) => {
  try {
    const { batch_year } = req.query;

    let query = `
      SELECT department,
             SUM(total_students) AS total,
             SUM(placed_count)   AS placed,
             AVG(avg_package)    AS avg_pkg
      FROM PlacementStats
      WHERE 1=1
    `;
    const params = [];
    if (batch_year) { query += ' AND batch_year=?'; params.push(batch_year); }
    query += ' GROUP BY department ORDER BY placed DESC';

    const [stats] = await db.query(query, params);
    res.json({ stats });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};