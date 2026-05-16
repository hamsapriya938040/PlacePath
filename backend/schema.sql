CREATE DATABASE IF NOT EXISTS placepath;
USE placepath;

-- 1. CollegeAdmin
CREATE TABLE CollegeAdmin (
  admin_id    INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(100) NOT NULL,
  email       VARCHAR(100) UNIQUE NOT NULL,
  phone       VARCHAR(15) NOT NULL,
  password    VARCHAR(255) NOT NULL,
  role_level  VARCHAR(50) DEFAULT 'admin',
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Students
CREATE TABLE Students (
  student_id                  INT AUTO_INCREMENT PRIMARY KEY,
  usn                         VARCHAR(20) UNIQUE NOT NULL,
  name                        VARCHAR(100) NOT NULL,
  email                       VARCHAR(100) UNIQUE NOT NULL,
  phone                       VARCHAR(15) NOT NULL,
  password                    VARCHAR(255) NOT NULL,
  gender                      ENUM('Male','Female','Other'),
  department                  VARCHAR(100),
  batch_year                  YEAR,
  college_name                VARCHAR(150),
  address                     TEXT,
  cgpa                        DECIMAL(4,2) NOT NULL,
  tenth_percent               DECIMAL(5,2),
  twelth_percent              DECIMAL(5,2),
  active_backlogs             INT DEFAULT 0,
  experience                  TEXT,
  projects                    TEXT,
  languages_known             TEXT,
  links                       TEXT,
  preferences                 TEXT,
  profile_completeness_percent INT DEFAULT 0
);

-- 3. StudentSkills
CREATE TABLE StudentSkills (
  skill_id         INT AUTO_INCREMENT PRIMARY KEY,
  student_id       INT NOT NULL,
  skill_name       VARCHAR(100) NOT NULL,
  proficiency_level ENUM('Beginner','Intermediate','Expert'),
  FOREIGN KEY (student_id) REFERENCES Students(student_id) ON DELETE CASCADE
);

-- 4. Companies
CREATE TABLE Companies (
  company_id    INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(150) NOT NULL,
  sector        VARCHAR(100),
  work_location VARCHAR(150),
  website       VARCHAR(200),
  phone         VARCHAR(15)
);

-- 5. Recruiters
CREATE TABLE Recruiters (
  recruiter_id  INT AUTO_INCREMENT PRIMARY KEY,
  company_id    INT,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(100) UNIQUE NOT NULL,
  phone         VARCHAR(15),
  password      VARCHAR(255) NOT NULL,
  designation   VARCHAR(100),
  status        ENUM('Pending','Approved','Rejected') DEFAULT 'Pending',
  FOREIGN KEY (company_id) REFERENCES Companies(company_id) ON DELETE SET NULL
);

-- 6. JobOpenings
CREATE TABLE JobOpenings (
  job_id           INT AUTO_INCREMENT PRIMARY KEY,
  company_id       INT,
  recruiter_id     INT,
  role             VARCHAR(150) NOT NULL,
  package          DECIMAL(10,2),
  eligibility_cgpa DECIMAL(4,2),
  deadline         DATE NOT NULL,
  offer_type       ENUM('OnCampus','OffCampus','PPO'),
  status           ENUM('Open','Closed','Filled') DEFAULT 'Open',
  FOREIGN KEY (company_id)   REFERENCES Companies(company_id) ON DELETE SET NULL,
  FOREIGN KEY (recruiter_id) REFERENCES Recruiters(recruiter_id) ON DELETE SET NULL
);

-- 7. JobSkillsRequired
CREATE TABLE JobSkillsRequired (
  req_id       INT AUTO_INCREMENT PRIMARY KEY,
  job_id       INT NOT NULL,
  skill_name   VARCHAR(100) NOT NULL,
  is_mandatory BOOLEAN DEFAULT TRUE,
  FOREIGN KEY (job_id) REFERENCES JobOpenings(job_id) ON DELETE CASCADE
);

-- 8. EligibilityRules
CREATE TABLE EligibilityRules (
  rule_id                  INT AUTO_INCREMENT PRIMARY KEY,
  job_id                   INT UNIQUE NOT NULL,
  min_cgpa                 DECIMAL(4,2) NOT NULL,
  max_backlogs             INT DEFAULT 0,
  already_placed_allowed   BOOLEAN DEFAULT FALSE,
  FOREIGN KEY (job_id) REFERENCES JobOpenings(job_id) ON DELETE CASCADE
);

-- 9. EligibilityDepartments
CREATE TABLE EligibilityDepartments (
  dept_rule_id    INT AUTO_INCREMENT PRIMARY KEY,
  rule_id         INT NOT NULL,
  department_name VARCHAR(100) NOT NULL,
  FOREIGN KEY (rule_id) REFERENCES EligibilityRules(rule_id) ON DELETE CASCADE
);

-- 10. Applications
CREATE TABLE Applications (
  app_id           INT AUTO_INCREMENT PRIMARY KEY,
  student_id       INT NOT NULL,
  job_id           INT NOT NULL,
  applied_date     DATE NOT NULL,
  status           ENUM('Applied','Shortlisted','Rejected','Hired') DEFAULT 'Applied',
  offer_letter_url VARCHAR(300),
  last_updated     TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (student_id) REFERENCES Students(student_id) ON DELETE CASCADE,
  FOREIGN KEY (job_id)     REFERENCES JobOpenings(job_id) ON DELETE CASCADE
);

-- 11. InterviewRounds
CREATE TABLE InterviewRounds (
  round_id      INT AUTO_INCREMENT PRIMARY KEY,
  app_id        INT NOT NULL,
  round_number  INT NOT NULL,
  round_type    ENUM('Aptitude','Technical','HR','Final'),
  scheduled_at  DATETIME,
  result        ENUM('Pass','Fail','Pending') DEFAULT 'Pending',
  feedback      TEXT,
  FOREIGN KEY (app_id) REFERENCES Applications(app_id) ON DELETE CASCADE
);

-- 12. PlacementStats
CREATE TABLE PlacementStats (
  stat_id          INT AUTO_INCREMENT PRIMARY KEY,
  admin_id         INT,
  department       VARCHAR(100) NOT NULL,
  batch_year       YEAR NOT NULL,
  total_students   INT DEFAULT 0,
  placed_count     INT DEFAULT 0,
  unplaced_count   INT DEFAULT 0,
  avg_package      DECIMAL(10,2),
  highest_package  DECIMAL(10,2),
  lowest_package   DECIMAL(10,2),
  median_package   DECIMAL(10,2),
  male_placed      INT DEFAULT 0,
  female_placed    INT DEFAULT 0,
  oncampus_count   INT DEFAULT 0,
  offcampus_count  INT DEFAULT 0,
  ppo_count        INT DEFAULT 0,
  FOREIGN KEY (admin_id) REFERENCES CollegeAdmin(admin_id) ON DELETE SET NULL
);

-- Seed one default admin
INSERT INTO CollegeAdmin (name, email, phone, password, role_level)
VALUES ('Super Admin', 'admin@placepath.com', '9999999999',
'$2b$10$placeholder_replace_after_hashing', 'superadmin');