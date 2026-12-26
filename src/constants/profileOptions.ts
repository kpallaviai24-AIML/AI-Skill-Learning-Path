export const EDUCATION_LEVELS = [
  'Diploma',
  'Undergraduate',
  'Postgraduate',
  'Other',
] as const;

export const DEPARTMENTS = [
  'Computer Science and Engineering',
  'Artificial Intelligence and Machine Learning',
  'Information Science and Engineering',
  'Electronics and Communication Engineering',
  'Electrical and Electronics Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
  'Other',
] as const;

export const CAREER_INTERESTS = [
  'Artificial Intelligence',
  'Machine Learning',
  'Data Science',
  'Software Development',
  'Web Development',
  'Cybersecurity',
  'Cloud Computing',
  'Data Engineering',
  'Networking',
  'Embedded Systems',
  'Robotics',
  'Internet of Things',
  'Other',
] as const;

export interface TargetRoleSuggestion {
  label: string;
  careerGoalId: string;
  relatedInterests: string[];
}

export const TARGET_ROLE_SUGGESTIONS: TargetRoleSuggestion[] = [
  {
    label: 'AI/ML Engineer',
    careerGoalId: 'career_ml_engineer',
    relatedInterests: ['Artificial Intelligence', 'Machine Learning', 'Data Science'],
  },
  {
    label: 'AI Engineer',
    careerGoalId: 'career_ai_engineer',
    relatedInterests: ['Artificial Intelligence', 'Machine Learning', 'Software Development'],
  },
  {
    label: 'Data Scientist',
    careerGoalId: 'career_data_scientist',
    relatedInterests: ['Data Science', 'Machine Learning', 'Artificial Intelligence', 'Data Engineering'],
  },
  {
    label: 'Data Analyst',
    careerGoalId: 'career_data_analyst',
    relatedInterests: ['Data Science', 'Data Engineering'],
  },
  {
    label: 'Python Developer',
    careerGoalId: 'career_software_engineer',
    relatedInterests: ['Software Development', 'Artificial Intelligence', 'Machine Learning', 'Data Engineering'],
  },
  {
    label: 'Full Stack Developer',
    careerGoalId: 'career_web_developer',
    relatedInterests: ['Web Development', 'Software Development'],
  },
  {
    label: 'Frontend Developer',
    careerGoalId: 'career_web_developer',
    relatedInterests: ['Web Development', 'Software Development'],
  },
  {
    label: 'Backend Developer',
    careerGoalId: 'career_software_engineer',
    relatedInterests: ['Software Development', 'Web Development', 'Cloud Computing', 'Data Engineering'],
  },
  {
    label: 'Cybersecurity Analyst',
    careerGoalId: 'career_cybersecurity_analyst',
    relatedInterests: ['Cybersecurity', 'Networking', 'Cloud Computing'],
  },
  {
    label: 'Cloud Engineer',
    careerGoalId: 'career_cloud_engineer',
    relatedInterests: ['Cloud Computing', 'Networking', 'Software Development'],
  },
  {
    label: 'DevOps Engineer',
    careerGoalId: 'career_cloud_engineer',
    relatedInterests: ['Cloud Computing', 'Software Development', 'Networking'],
  },
  {
    label: 'Network Engineer',
    careerGoalId: 'career_cybersecurity_analyst',
    relatedInterests: ['Networking', 'Cybersecurity', 'Cloud Computing', 'Internet of Things'],
  },
  {
    label: 'Rotating Equipment Maintenance Technician',
    careerGoalId: 'career_rotating_maint_tech',
    relatedInterests: ['Robotics', 'Embedded Systems', 'Internet of Things', 'Other'],
  },
  {
    label: 'Predictive Maintenance Analyst',
    careerGoalId: 'career_predictive_analytics',
    relatedInterests: ['Internet of Things', 'Embedded Systems', 'Machine Learning', 'Data Science', 'Robotics'],
  },
  {
    label: 'Other',
    careerGoalId: 'career_software_engineer',
    relatedInterests: [],
  },
];

export function getSuggestedRolesForInterests(selectedInterests: string[]): {
  matched: TargetRoleSuggestion[];
  others: TargetRoleSuggestion[];
} {
  const interestSet = new Set(selectedInterests.filter((i) => i !== 'Other'));
  if (interestSet.size === 0) {
    return {
      matched: TARGET_ROLE_SUGGESTIONS,
      others: [],
    };
  }
  const matched: TargetRoleSuggestion[] = [];
  const others: TargetRoleSuggestion[] = [];
  for (const role of TARGET_ROLE_SUGGESTIONS) {
    if (role.label === 'Other') {
      matched.push(role);
      continue;
    }
    const overlap = role.relatedInterests.some((ri) => interestSet.has(ri));
    if (overlap) {
      matched.push(role);
    } else {
      others.push(role);
    }
  }
  return { matched, others };
}

export function isSafeExternalUrl(url: string | null | undefined): url is string {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
