/**
 * Reference structure for the boards and exams SkillLens launches with.
 * Only well-established public facts are included here (names, score scales, sections, marking).
 * Everything is editable in the admin panel; detailed syllabi are added by the content team.
 */
type Q = {
  code: string; name: string; scoringSystem: string; scoringConfig?: Record<string, unknown>; hasCourseLevels?: boolean
  description?: string; levels?: string[]; sessions?: { name: string; year: number; month?: number }[]
  subjects?: { code: string; name: string; group?: string; levels?: [string, string][] }[]
  papers?: { code: string; name: string; durationMinutes?: number; totalMarks?: number; markingConfig?: Record<string, unknown> }[]
}
type B = { code: string; name: string; shortName?: string; category: string; country?: string; website?: string; qualifications: Q[] }

const ib17 = { min: 1, max: 7, step: 1, note: 'Subject grades 1–7; DP total up to 45 including up to 3 core points (TOK/EE).' }
const pct = { min: 0, max: 100, unit: '%' }
const stateBoard = (code: string, name: string, shortName: string, website: string | undefined, q10: string, q12: string): B => ({
  code, name, shortName, category: 'indian_state_board', country: 'IN', website,
  qualifications: [
    { code: 'X', name: q10, scoringSystem: 'percentage', scoringConfig: pct, levels: ['Class 9', 'Class 10'] },
    { code: 'XII', name: q12, scoringSystem: 'percentage', scoringConfig: pct, levels: ['Class 11', 'Class 12'] },
  ],
})

export const BOARDS: B[] = [
  {
    code: 'IB', name: 'International Baccalaureate', shortName: 'IB', category: 'international_curriculum', country: 'International', website: 'https://www.ibo.org',
    qualifications: [
      { code: 'MYP', name: 'Middle Years Programme (MYP)', scoringSystem: 'ib_1_7', scoringConfig: { ...ib17, note: 'Criterion-based; final grades 1–7.' }, levels: ['MYP 1', 'MYP 2', 'MYP 3', 'MYP 4', 'MYP 5'] },
      { code: 'CP', name: 'Career-related Programme (CP)', scoringSystem: 'ib_1_7', scoringConfig: ib17, levels: ['CP Year 1', 'CP Year 2'] },
      {
        code: 'DP', name: 'Diploma Programme (DP)', scoringSystem: 'ib_1_7', scoringConfig: { ...ib17, diplomaMax: 45, corePointsMax: 3 }, hasCourseLevels: true,
        levels: ['DP Year 1', 'DP Year 2'],
        sessions: [{ name: 'May 2027', year: 2027, month: 5 }, { name: 'November 2027', year: 2027, month: 11 }, { name: 'May 2028', year: 2028, month: 5 }],
        subjects: [
          { code: 'PHY', name: 'Physics', group: 'Group 4: Sciences', levels: [['SL', 'Standard Level'], ['HL', 'Higher Level']] },
          { code: 'CHE', name: 'Chemistry', group: 'Group 4: Sciences', levels: [['SL', 'Standard Level'], ['HL', 'Higher Level']] },
          { code: 'BIO', name: 'Biology', group: 'Group 4: Sciences', levels: [['SL', 'Standard Level'], ['HL', 'Higher Level']] },
          { code: 'MAA', name: 'Mathematics: Analysis and Approaches', group: 'Group 5: Mathematics', levels: [['SL', 'Standard Level'], ['HL', 'Higher Level']] },
          { code: 'MAI', name: 'Mathematics: Applications and Interpretation', group: 'Group 5: Mathematics', levels: [['SL', 'Standard Level'], ['HL', 'Higher Level']] },
          { code: 'ECO', name: 'Economics', group: 'Group 3: Individuals and Societies', levels: [['SL', 'Standard Level'], ['HL', 'Higher Level']] },
          { code: 'ENGAL', name: 'English A: Language and Literature', group: 'Group 1: Studies in Language and Literature', levels: [['SL', 'Standard Level'], ['HL', 'Higher Level']] },
          { code: 'TOK', name: 'Theory of Knowledge', group: 'DP Core' },
          { code: 'EE', name: 'Extended Essay', group: 'DP Core' },
          { code: 'CAS', name: 'Creativity, Activity, Service', group: 'DP Core' },
        ],
      },
    ],
  },
  {
    code: 'CBSE', name: 'Central Board of Secondary Education', shortName: 'CBSE', category: 'indian_national_board', country: 'IN', website: 'https://www.cbse.gov.in',
    qualifications: [
      { code: 'X', name: 'Secondary School Examination (Class 10)', scoringSystem: 'percentage', scoringConfig: pct, levels: ['Class 9', 'Class 10'],
        subjects: [{ code: '041', name: 'Mathematics Standard' }, { code: '086', name: 'Science' }] },
      { code: 'XII', name: 'Senior School Certificate Examination (Class 12)', scoringSystem: 'percentage', scoringConfig: pct, levels: ['Class 11', 'Class 12'],
        sessions: [{ name: 'February–March 2027', year: 2027, month: 2 }, { name: 'February–March 2028', year: 2028, month: 2 }],
        subjects: [
          { code: '041', name: 'Mathematics' }, { code: '042', name: 'Physics' }, { code: '043', name: 'Chemistry' },
          { code: '044', name: 'Biology' }, { code: '030', name: 'Economics' }, { code: '083', name: 'Computer Science' },
        ] },
    ],
  },
  {
    code: 'CISCE', name: 'Council for the Indian School Certificate Examinations', shortName: 'CISCE', category: 'indian_national_board', country: 'IN', website: 'https://cisce.org',
    qualifications: [
      { code: 'ICSE', name: 'ICSE (Class 10)', scoringSystem: 'percentage', scoringConfig: pct, levels: ['Class 9', 'Class 10'] },
      { code: 'ISC', name: 'ISC (Class 12)', scoringSystem: 'percentage', scoringConfig: pct, levels: ['Class 11', 'Class 12'] },
    ],
  },
  stateBoard('MH', 'Maharashtra State Board of Secondary and Higher Secondary Education', 'Maharashtra Board', 'https://mahahsscboard.in', 'SSC (Class 10)', 'HSC (Class 12)'),
  stateBoard('TS', 'Telangana State Boards (BSE / BIE)', 'Telangana Board', undefined, 'SSC (Class 10)', 'Intermediate (Class 12)'),
  stateBoard('AP', 'Andhra Pradesh State Boards (BSE / BIE)', 'AP Board', undefined, 'SSC (Class 10)', 'Intermediate (Class 12)'),
  stateBoard('KA', 'Karnataka School Examination and Assessment Board', 'Karnataka Board', undefined, 'SSLC (Class 10)', 'II PUC (Class 12)'),
  stateBoard('TN', 'Tamil Nadu State Board', 'TN Board', undefined, 'SSLC (Class 10)', 'HSC (Class 12)'),
  stateBoard('KL', 'Kerala State Board', 'Kerala Board', undefined, 'SSLC (Class 10)', 'HSE (Class 12)'),
  {
    code: 'CAIE', name: 'Cambridge International Education', shortName: 'Cambridge', category: 'international_curriculum', country: 'International', website: 'https://www.cambridgeinternational.org',
    qualifications: [
      { code: 'IGCSE', name: 'Cambridge IGCSE', scoringSystem: 'letter_grade', scoringConfig: { scales: ['A*–G', '9–1'], note: 'Scale depends on the syllabus.' }, hasCourseLevels: true, levels: ['Grade 9', 'Grade 10'],
        subjects: [
          { code: '0625', name: 'Physics', levels: [['CORE', 'Core'], ['EXT', 'Extended']] },
          { code: '0580', name: 'Mathematics', levels: [['CORE', 'Core'], ['EXT', 'Extended']] },
        ] },
      { code: 'OLEVEL', name: 'Cambridge O Level', scoringSystem: 'letter_grade', scoringConfig: { scale: 'A*–E' } },
      { code: 'ASAL', name: 'Cambridge International AS & A Level', scoringSystem: 'letter_grade', scoringConfig: { asScale: 'a–e', aLevelScale: 'A*–E' }, hasCourseLevels: true, levels: ['AS (Year 12)', 'A Level (Year 13)'] },
    ],
  },
  {
    code: 'EDEXCEL', name: 'Pearson Edexcel', shortName: 'Edexcel', category: 'uk_qualification', country: 'GB', website: 'https://qualifications.pearson.com',
    qualifications: [
      { code: 'IGCSE', name: 'Pearson Edexcel International GCSE', scoringSystem: 'letter_grade', scoringConfig: { scale: '9–1' } },
      { code: 'IAL', name: 'Pearson Edexcel International A Level', scoringSystem: 'letter_grade', scoringConfig: { scale: 'A*–E' } },
      { code: 'GCSE', name: 'GCSE', scoringSystem: 'letter_grade', scoringConfig: { scale: '9–1' } },
    ],
  },
  {
    code: 'CB', name: 'College Board', shortName: 'College Board', category: 'us_qualification', country: 'US', website: 'https://www.collegeboard.org',
    qualifications: [
      {
        code: 'SAT', name: 'SAT', scoringSystem: 'scaled_score',
        scoringConfig: { min: 400, max: 1600, step: 10, sections: [{ code: 'RW', name: 'Reading and Writing', min: 200, max: 800 }, { code: 'M', name: 'Math', min: 200, max: 800 }] },
        subjects: [{ code: 'RW', name: 'Reading and Writing' }, { code: 'MATH', name: 'Math' }],
        papers: [
          { code: 'RW', name: 'Reading and Writing (2 modules)', durationMinutes: 64, markingConfig: { negativeMarking: false, adaptive: true } },
          { code: 'M', name: 'Math (2 modules)', durationMinutes: 70, markingConfig: { negativeMarking: false, adaptive: true, calculatorAllowed: true } },
        ],
      },
      { code: 'AP', name: 'Advanced Placement (AP)', scoringSystem: 'ap_1_5', scoringConfig: { min: 1, max: 5 } },
    ],
  },
  {
    code: 'ACT', name: 'ACT', shortName: 'ACT', category: 'us_qualification', country: 'US', website: 'https://www.act.org',
    qualifications: [{ code: 'ACT', name: 'ACT', scoringSystem: 'composite_score', scoringConfig: { min: 1, max: 36, sections: ['English', 'Mathematics', 'Reading', 'Science (optional)'], note: 'Check the current section rules before publishing mock tests.' } }],
  },
  {
    code: 'IELTS', name: 'IELTS', shortName: 'IELTS', category: 'language_test', country: 'International', website: 'https://ielts.org',
    qualifications: [
      { code: 'ACAD', name: 'IELTS Academic', scoringSystem: 'band_score', scoringConfig: { min: 0, max: 9, step: 0.5, skills: ['Listening', 'Reading', 'Writing', 'Speaking'] } },
      { code: 'GT', name: 'IELTS General Training', scoringSystem: 'band_score', scoringConfig: { min: 0, max: 9, step: 0.5, skills: ['Listening', 'Reading', 'Writing', 'Speaking'] } },
    ],
  },
  {
    code: 'ETS', name: 'ETS', shortName: 'ETS', category: 'competitive_exam', country: 'International', website: 'https://www.ets.org',
    qualifications: [
      { code: 'TOEFL', name: 'TOEFL iBT', scoringSystem: 'custom', scoringConfig: { note: 'Configure the current official TOEFL score scale before enabling predictions.' } },
      { code: 'GRE', name: 'GRE General Test', scoringSystem: 'scaled_score', scoringConfig: { min: 260, max: 340, sections: [{ code: 'V', name: 'Verbal Reasoning', min: 130, max: 170 }, { code: 'Q', name: 'Quantitative Reasoning', min: 130, max: 170 }, { code: 'AWA', name: 'Analytical Writing', min: 0, max: 6, step: 0.5 }] } },
    ],
  },
  {
    code: 'GMAC', name: 'Graduate Management Admission Council', shortName: 'GMAC', category: 'competitive_exam', country: 'International', website: 'https://www.mba.com',
    qualifications: [{ code: 'GMAT', name: 'GMAT Focus Edition', scoringSystem: 'scaled_score', scoringConfig: { min: 205, max: 805, sections: ['Quantitative Reasoning', 'Verbal Reasoning', 'Data Insights'] } }],
  },
  {
    code: 'NTA', name: 'National Testing Agency', shortName: 'NTA', category: 'competitive_exam', country: 'IN', website: 'https://nta.ac.in',
    qualifications: [
      { code: 'JEEMAIN', name: 'JEE Main', scoringSystem: 'marks_rank', scoringConfig: { output: 'NTA percentile' }, subjects: [{ code: 'PHY', name: 'Physics' }, { code: 'CHE', name: 'Chemistry' }, { code: 'MAT', name: 'Mathematics' }],
        papers: [{ code: 'P1', name: 'Paper 1 (B.E./B.Tech)', durationMinutes: 180, markingConfig: { correct: 4, negativeMarking: { mcq_single: -1, numerical: -1 }, unanswered: 0 } }] },
      { code: 'NEETUG', name: 'NEET (UG)', scoringSystem: 'marks_rank', scoringConfig: { maxMarks: 720, output: 'All India Rank' }, subjects: [{ code: 'PHY', name: 'Physics' }, { code: 'CHE', name: 'Chemistry' }, { code: 'BIO', name: 'Biology (Botany and Zoology)' }],
        papers: [{ code: 'P1', name: 'NEET (UG) paper', durationMinutes: 180, totalMarks: 720, markingConfig: { correct: 4, negativeMarking: { mcq_single: -1 }, unanswered: 0 } }] },
      { code: 'CUETUG', name: 'CUET (UG)', scoringSystem: 'marks_rank', scoringConfig: { output: 'Normalised score' } },
    ],
  },
  {
    code: 'JAB', name: 'Joint Admission Board (IITs)', shortName: 'JEE Advanced', category: 'competitive_exam', country: 'IN', website: 'https://jeeadv.ac.in',
    qualifications: [{ code: 'JEEADV', name: 'JEE Advanced', scoringSystem: 'marks_rank', scoringConfig: { output: 'Common Rank List', note: 'Marking scheme varies by question type and year; set it per paper.' }, subjects: [{ code: 'PHY', name: 'Physics' }, { code: 'CHE', name: 'Chemistry' }, { code: 'MAT', name: 'Mathematics' }] }],
  },
  {
    code: 'CNLU', name: 'Consortium of National Law Universities', shortName: 'CLAT', category: 'competitive_exam', country: 'IN', website: 'https://consortiumofnlus.ac.in',
    qualifications: [{ code: 'CLATUG', name: 'CLAT (UG)', scoringSystem: 'marks_rank', scoringConfig: { output: 'All India Rank' },
      papers: [{ code: 'P1', name: 'CLAT UG paper', durationMinutes: 120, markingConfig: { correct: 1, negativeMarking: { mcq_single: -0.25 } } }] }],
  },
]

/** Sample syllabus trees (structure only), used by the sample question banks. */
export const SAMPLE_TREES = {
  ibPhysics: {
    board: 'IB', qualification: 'DP', subject: 'PHY',
    units: [
      { code: 'A', name: 'Space, time and motion', topics: [
        { code: 'A.1', name: 'Kinematics', subtopics: ['Displacement, velocity and acceleration', 'Projectile motion'] },
        { code: 'A.2', name: 'Forces and momentum', subtopics: ["Newton's laws of motion", 'Momentum and impulse', 'Conservation of momentum'] },
        { code: 'A.3', name: 'Work, energy and power', subtopics: ['Work and energy transfers', 'Power and efficiency'] },
        { code: 'A.4', name: 'Rigid body mechanics', hl: true, subtopics: ['Torque', 'Rotational dynamics'] },
      ] },
      { code: 'B', name: 'The particulate nature of matter', topics: [{ code: 'B.1', name: 'Thermal energy transfers', subtopics: [] }] },
      { code: 'C', name: 'Wave behaviour', topics: [{ code: 'C.1', name: 'Simple harmonic motion', subtopics: [] }] },
      { code: 'D', name: 'Fields', topics: [{ code: 'D.1', name: 'Gravitational fields', subtopics: [] }] },
      { code: 'E', name: 'Nuclear and quantum physics', topics: [{ code: 'E.1', name: 'Structure of the atom', subtopics: [] }] },
    ],
  },
  cbseMaths: {
    board: 'CBSE', qualification: 'XII', subject: '041',
    units: [
      { code: 'I', name: 'Relations and Functions', topics: [{ name: 'Relations and Functions', subtopics: [] }, { name: 'Inverse Trigonometric Functions', subtopics: [] }] },
      { code: 'II', name: 'Algebra', topics: [{ name: 'Matrices', subtopics: [] }, { name: 'Determinants', subtopics: [] }] },
      { code: 'III', name: 'Calculus', topics: [
        { name: 'Continuity and Differentiability', subtopics: [] },
        { name: 'Applications of Derivatives', subtopics: [] },
        { name: 'Integrals', subtopics: ['Indefinite integrals', 'Definite integrals'] },
        { name: 'Applications of Integrals', subtopics: [] },
        { name: 'Differential Equations', subtopics: [] },
      ] },
      { code: 'IV', name: 'Vectors and Three-Dimensional Geometry', topics: [{ name: 'Vectors', subtopics: [] }, { name: 'Three-dimensional Geometry', subtopics: [] }] },
      { code: 'V', name: 'Linear Programming', topics: [{ name: 'Linear Programming', subtopics: [] }] },
      { code: 'VI', name: 'Probability', topics: [{ name: 'Probability', subtopics: [] }] },
    ],
  },
  satMath: {
    board: 'CB', qualification: 'SAT', subject: 'MATH',
    units: [
      { name: 'Algebra', topics: [{ name: 'Linear equations in one variable', subtopics: [] }, { name: 'Systems of two linear equations', subtopics: [] }] },
      { name: 'Advanced Math', topics: [{ name: 'Nonlinear functions', subtopics: [] }, { name: 'Equivalent expressions', subtopics: [] }] },
      { name: 'Problem-Solving and Data Analysis', topics: [{ name: 'Ratios, rates and proportions', subtopics: [] }, { name: 'Percentages', subtopics: [] }] },
      { name: 'Geometry and Trigonometry', topics: [{ name: 'Right triangles and trigonometry', subtopics: [] }, { name: 'Circles', subtopics: [] }] },
    ],
  },
}

const L = (inr: number) => inr * 100

/** Launch pricing hypotheses from the product brief. Editable in Admin → Plans. */
export const PLANS = [
  { code: 'student_free', audience: 'student', tier: 'free', name: 'Free', monthly: 0, yearly: 0, sortOrder: 1,
    features: ['Limited question bank access', 'Basic practice', 'Basic progress tracking', 'Limited AI assistance', 'Basic streak tracking'],
    entitlements: { questionAccessTier: 'free', practiceQuestionsPerDay: 30, mockTestsPerMonth: 1, aiTutorMessagesPerMonth: 20, studyPlanner: false, revisionResources: false, detailedAnalytics: false, predictedGrades: false, careerCompatibility: false, courseRecommendations: false, streakFreezesPerMonth: 0 } },
  { code: 'student_plus', audience: 'student', tier: 'plus', name: 'Plus', monthly: L(299), yearly: L(2499), sortOrder: 2,
    features: ['Expanded question bank', 'Topic-wise practice', 'Revision resources', 'Study planner', 'Detailed analytics', 'More mock tests', 'Increased AI tutor allowance'],
    entitlements: { questionAccessTier: 'plus', practiceQuestionsPerDay: null, mockTestsPerMonth: 6, aiTutorMessagesPerMonth: 300, studyPlanner: true, revisionResources: true, detailedAnalytics: true, predictedGrades: false, careerCompatibility: false, courseRecommendations: false, streakFreezesPerMonth: 1 } },
  { code: 'student_pro', audience: 'student', tier: 'pro', name: 'Pro', monthly: L(499), yearly: L(3999), sortOrder: 3,
    features: ['Full premium question bank', 'Advanced analytics', 'Predicted grade estimates', 'AI learning assistant', 'Personalised revision plans', 'Advanced mock exams', 'Career compatibility', 'Course recommendations'],
    entitlements: { questionAccessTier: 'pro', practiceQuestionsPerDay: null, mockTestsPerMonth: null, aiTutorMessagesPerMonth: 1500, studyPlanner: true, revisionResources: true, detailedAnalytics: true, predictedGrades: true, careerCompatibility: true, courseRecommendations: true, streakFreezesPerMonth: 3 } },
  { code: 'institution_starter', audience: 'institution', tier: 'starter', name: 'Starter', monthly: null, yearly: L(30000), includedSeats: 100, sortOrder: 11,
    features: ['Institution dashboard', 'Up to 100 students', 'Student management', 'Basic analytics', 'Limited custom assessments'],
    entitlements: { questionAccessTier: 'plus', practiceQuestionsPerDay: null, mockTestsPerMonth: 4, aiTutorMessagesPerMonth: 100, studyPlanner: true, revisionResources: true, detailedAnalytics: false, predictedGrades: false, careerCompatibility: false, courseRecommendations: false, streakFreezesPerMonth: 0, studentSeats: 100, teacherAccounts: 5, customAssessmentsPerMonth: 10, privateQuestionBank: false, storageMb: 1024 } },
  { code: 'institution_growth', audience: 'institution', tier: 'growth', name: 'Growth', monthly: null, yearly: L(75000), includedSeats: 300, sortOrder: 12,
    features: ['Up to 300 students', 'Custom question banks', 'Teacher accounts', 'Bulk onboarding', 'Department analytics', 'Assessment scheduling', 'Report exports'],
    entitlements: { questionAccessTier: 'pro', practiceQuestionsPerDay: null, mockTestsPerMonth: null, aiTutorMessagesPerMonth: 300, studyPlanner: true, revisionResources: true, detailedAnalytics: true, predictedGrades: true, careerCompatibility: true, courseRecommendations: true, streakFreezesPerMonth: 1, studentSeats: 300, teacherAccounts: 30, customAssessmentsPerMonth: null, privateQuestionBank: true, storageMb: 10240 } },
  { code: 'institution_enterprise', audience: 'institution', tier: 'enterprise', name: 'Enterprise', monthly: null, yearly: L(150000), custom: true, sortOrder: 13,
    features: ['Custom student capacity', 'Advanced analytics', 'Dedicated onboarding', 'Multiple departments', 'Custom assessment modules', 'API integrations', 'Priority support', 'Custom reporting'],
    entitlements: { questionAccessTier: 'pro', practiceQuestionsPerDay: null, mockTestsPerMonth: null, aiTutorMessagesPerMonth: 600, studyPlanner: true, revisionResources: true, detailedAnalytics: true, predictedGrades: true, careerCompatibility: true, courseRecommendations: true, streakFreezesPerMonth: 2, studentSeats: null, teacherAccounts: null, customAssessmentsPerMonth: null, privateQuestionBank: true, storageMb: null, apiCallsPerMonth: 100000 } },
  { code: 'recruiter_starter', audience: 'recruiter', tier: 'starter', name: 'Starter', monthly: L(1999), yearly: null, sortOrder: 21,
    features: ['Company profile', 'Basic opportunity listings', 'Limited candidate discovery'],
    entitlements: { questionAccessTier: 'free', practiceQuestionsPerDay: 0, mockTestsPerMonth: 0, aiTutorMessagesPerMonth: 0, studyPlanner: false, revisionResources: false, detailedAnalytics: false, predictedGrades: false, careerCompatibility: false, courseRecommendations: false, streakFreezesPerMonth: 0, recruiterSeats: 1, candidateSearchesPerMonth: 50 } },
  { code: 'recruiter_growth', audience: 'recruiter', tier: 'growth', name: 'Growth', monthly: L(4999), yearly: null, sortOrder: 22,
    features: ['Advanced candidate search', 'Skill filters', 'Shortlists', 'Hiring analytics', 'Multiple recruiter accounts'],
    entitlements: { questionAccessTier: 'free', practiceQuestionsPerDay: 0, mockTestsPerMonth: 0, aiTutorMessagesPerMonth: 0, studyPlanner: false, revisionResources: false, detailedAnalytics: true, predictedGrades: false, careerCompatibility: false, courseRecommendations: false, streakFreezesPerMonth: 0, recruiterSeats: 5, candidateSearchesPerMonth: 500 } },
  { code: 'recruiter_enterprise', audience: 'recruiter', tier: 'enterprise', name: 'Enterprise', monthly: L(9999), yearly: null, custom: true, sortOrder: 23,
    features: ['Custom hiring workflows', 'Bulk access', 'Advanced integrations', 'Dedicated account support', 'Custom analytics'],
    entitlements: { questionAccessTier: 'free', practiceQuestionsPerDay: 0, mockTestsPerMonth: 0, aiTutorMessagesPerMonth: 0, studyPlanner: false, revisionResources: false, detailedAnalytics: true, predictedGrades: false, careerCompatibility: false, courseRecommendations: false, streakFreezesPerMonth: 0, recruiterSeats: null, candidateSearchesPerMonth: null, apiCallsPerMonth: 50000 } },
] as const

export const ACHIEVEMENTS = [
  { code: 'first_correct', name: 'First steps', description: 'Answer your first question correctly.', criteria: { correctAnswers: 1 }, xpReward: 10 },
  { code: 'correct_100', name: 'Century', description: 'Answer 100 questions correctly.', criteria: { correctAnswers: 100 }, xpReward: 100 },
  { code: 'streak_7', name: 'Week strong', description: 'Study 7 days in a row.', criteria: { streak: 7 }, xpReward: 70 },
  { code: 'streak_30', name: 'Habit formed', description: 'Study 30 days in a row.', criteria: { streak: 30 }, xpReward: 300 },
  { code: 'topic_mastery', name: 'Topic master', description: 'Reach 80% accuracy on 20+ questions in one topic.', criteria: { topicAccuracy: 0.8, minAttempts: 20 }, xpReward: 150 },
]
