export const MARQUEE = ['Assess your potential', 'Build your skills', 'Discover opportunities', 'Prepare for tomorrow']

export const PILLARS = [
  { n: '01', icon: 'assess', t: 'Assess', d: 'Validated, adaptive assessments measure aptitude, domain knowledge and behavioural strengths — not just what you memorised.' },
  { n: '02', icon: 'gap', t: 'Identify', d: 'AI maps every result against role benchmarks to show precisely where you stand and which gaps matter most.' },
  { n: '03', icon: 'build', t: 'Develop', d: 'Personalised practice tracks, projects and resources close those gaps with measurable, week-by-week progress.' },
  { n: '04', icon: 'launch', t: 'Prepare', d: 'Verified skill profiles and readiness scores carry you into interviews, placements and the opportunities ahead.' },
]

export const CATEGORIES = [
  { n: '01', t: 'Aptitude & reasoning', d: 'Logical, numerical, verbal and abstract reasoning — the cognitive foundations every role relies on.', chips: ['Logical', 'Quantitative', 'Verbal', 'Abstract'], cls: 'c-7 dark' },
  { n: '02', t: 'Technical skills', d: 'Hands-on evaluation of coding, data and domain skills in realistic environments.', chips: ['Programming', 'Data', 'Cloud', 'Domain'], cls: 'c-5 blue' },
  { n: '03', t: 'Communication', d: 'Written and spoken clarity, comprehension and structured expression.', chips: ['Writing', 'Speaking', 'Listening'], cls: 'c-4' },
  { n: '04', t: 'Behavioural & personality', d: 'Work-style preferences, collaboration and leadership tendencies.', chips: ['Teamwork', 'Ownership', 'Adaptability'], cls: 'c-4' },
  { n: '05', t: 'Career interest', d: 'Interest and motivation profiling that points toward the paths that fit.', chips: ['Interests', 'Values', 'Fit'], cls: 'c-4' },
  { n: '06', t: 'Role-readiness simulations', d: 'Scenario-based tasks that mirror real work — case studies, situational judgement and job simulations built for specific roles.', chips: ['Case studies', 'Situational judgement', 'Job simulations'], cls: 'c-12 dark' },
]

export const JOURNEY = [
  { t: 'Baseline', d: 'A short adaptive diagnostic establishes your starting point across every relevant skill.' },
  { t: 'Insight', d: 'Your AI skill report highlights strengths, priority gaps and how you compare with role benchmarks.' },
  { t: 'Plan', d: 'A personalised roadmap sequences what to learn next — and why it matters for your goal.' },
  { t: 'Practice', d: 'Targeted exercises, projects and mock assessments adapt as your performance improves.' },
  { t: 'Prove', d: 'Re-assess, earn a verified skill profile and share it with institutions and recruiters.' },
]

export const WHY = [
  { icon: 'brain', t: 'Intelligence, not just scores', d: 'Every result becomes an explained insight with a clear next step.' },
  { icon: 'target', t: 'Benchmarked to real roles', d: 'Skills are measured against what roles actually require, not abstract averages.' },
  { icon: 'shield', t: 'Fair & secure by design', d: 'Proctoring options, bias-aware item design and privacy-first data handling.' },
  { icon: 'layers', t: 'One platform, three sides', d: 'Students, institutions and recruiters share a common language of skills.' },
  { icon: 'bolt', t: 'Fast to deploy', d: 'Launch cohorts and campaigns in days with ready-made assessment libraries.' },
  { icon: 'chart', t: 'Measurable outcomes', d: 'Track improvement over time and prove the impact of every programme.' },
]

export const FAQ = [
  { q: 'What is SkillLens?', a: 'SkillLens is a skill-intelligence platform that helps learners assess their abilities, understand their skill gaps, build real-world capabilities and prepare for opportunities — while giving institutions and recruiters reliable, comparable insight into skills.' },
  { q: 'Who is SkillLens for?', a: 'Three groups: students and early-career professionals who want to know where they stand and what to improve; schools, colleges and universities that want to measure and raise employability across cohorts; and recruiters who want to evaluate candidates on demonstrated skills.' },
  { q: 'What kinds of assessments are available?', a: 'Aptitude and reasoning, technical and domain skills, communication, behavioural and personality profiles, career-interest mapping and role-readiness simulations. Institutions and recruiters can also configure custom assessments.' },
  { q: 'How does the AI skill analysis work?', a: 'Responses are scored and analysed across skill dimensions, then compared with role benchmarks. The platform explains strengths and gaps in plain language and recommends a prioritised improvement plan. Results are designed to support — not replace — human judgement.' },
  { q: 'Is my data secure?', a: 'Data is encrypted in transit and at rest, access is role-based, and learners control who can see their profiles. Institutions and recruiters only see what a learner has chosen to share or what their programme agreement covers.' },
  { q: 'How do institutions or recruiters get started?', a: 'Create an account, choose your role, and our team will help you configure cohorts or hiring campaigns. You can also book a walkthrough from the For Institutions or For Recruiters pages.' },
]

export const AUDIENCES = {
  students: {
    eyebrow: 'For students',
    title: ['Know where you stand.', 'Grow where it counts.'],
    lead: 'Take assessments that reveal your true strengths, see exactly which skills to work on next, and build a verified profile that opens doors.',
    features: ['Free skill diagnostic with an instant AI report', 'Personalised learning roadmap toward your target role', 'Practice tests and mock interviews that adapt to you', 'A shareable, verified skill profile for applications'],
    cards: [
      { icon: 'search', t: 'Discover your strengths', d: 'Go beyond grades with a multidimensional view of aptitude, skills and work style.' },
      { icon: 'target', t: 'Close the right gaps', d: 'Prioritised recommendations focus your time on what moves your readiness most.' },
      { icon: 'launch', t: 'Get opportunity-ready', d: 'Track your readiness score and walk into placements with evidence of your ability.' },
    ],
    cta: 'Start your free assessment',
  },
  institutions: {
    eyebrow: 'For institutions',
    title: ['Measure employability.', 'Improve it at scale.'],
    lead: 'Give every learner a clear picture of their skills, and give faculty and placement teams the cohort-level insight to act on it.',
    features: ['Cohort-wide skill benchmarking across departments', 'Placement-readiness dashboards for faculty & leadership', 'Custom assessments mapped to your curriculum', 'Progress tracking and accreditation-ready reporting'],
    cards: [
      { icon: 'users', t: 'Cohort intelligence', d: 'See skill distributions by batch, programme and department at a glance.' },
      { icon: 'chart', t: 'Outcome tracking', d: 'Measure the impact of training interventions with before-and-after evidence.' },
      { icon: 'layers', t: 'Curriculum alignment', d: 'Map assessments to learning outcomes and industry expectations.' },
    ],
    cta: 'Book an institution walkthrough',
  },
  recruiters: {
    eyebrow: 'For recruiters',
    title: ['Hire for skills.', 'Not just résumés.'],
    lead: 'Screen candidates on demonstrated ability with role-specific assessments and transparent, comparable skill reports.',
    features: ['Role-specific assessments ready in minutes', 'Ranked shortlists with explainable skill scores', 'Proctoring options for high-stakes campaigns', 'Access to verified, opt-in candidate skill profiles'],
    cards: [
      { icon: 'bolt', t: 'Faster shortlisting', d: 'Move from hundreds of applicants to a confident shortlist on evidence.' },
      { icon: 'shield', t: 'Fairer decisions', d: 'Structured, consistent evaluation reduces noise and bias in early screening.' },
      { icon: 'globe', t: 'Wider talent reach', d: 'Discover skilled candidates beyond the usual campuses and keywords.' },
    ],
    cta: 'Talk to our hiring team',
  },
}
