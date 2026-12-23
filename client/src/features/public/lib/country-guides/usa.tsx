/** Employment guide: United States. */
export const usa = {
  id: "usa",
  name: "United States",
  flag: "🇺🇸", 
  currency: "USD",
  minWage: "$7.25/hour (federal minimum)",
  workingHours: "40 hours/week (overtime after 40)",
  funFact: "The US has over 180 different minimum wage rates across federal, state, and local jurisdictions. Some cities like Seattle have minimum wages exceeding $18/hour.",
  image: (
    <svg viewBox="0 0 400 300" className="w-full h-48 rounded-lg">
      <defs>
        <linearGradient id="usskyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#4682B4" />
          <stop offset="100%" stopColor="#B0E0E6" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#usskyGrad)" />
      <rect x="50" y="150" width="60" height="150" fill="#C0C0C0" />
      <rect x="120" y="120" width="80" height="180" fill="#A9A9A9" />
      <rect x="210" y="100" width="70" height="200" fill="#808080" />
      <rect x="290" y="130" width="60" height="170" fill="#696969" />
      <rect x="55" y="140" width="10" height="10" fill="#FFD700" />
      <rect x="75" y="155" width="10" height="10" fill="#FFD700" />
      <rect x="95" y="170" width="10" height="10" fill="#FFD700" />
      <rect x="130" y="110" width="15" height="15" fill="#FFD700" />
      <rect x="160" y="125" width="15" height="15" fill="#FFD700" />
      <rect x="220" y="90" width="12" height="12" fill="#FFD700" />
      <rect x="250" y="105" width="12" height="12" fill="#FFD700" />
      <circle cx="350" cy="50" r="20" fill="#FFD700" />
    </svg>
  ),
  guide: {
    overview: "The US operates on an at-will employment system with federal baseline protections and state-specific variations. Employment law is complex due to federal, state, and local jurisdictions, requiring careful compliance across multiple levels.",
    
    keyLaws: [
      "Fair Labor Standards Act (FLSA) - Wages, hours, and overtime",
      "Title VII Civil Rights Act - Prohibits discrimination",
      "Americans with Disabilities Act (ADA) - Disability accommodations", 
      "Family and Medical Leave Act (FMLA) - Unpaid family/medical leave",
      "Worker Adjustment and Retraining Notification (WARN) Act - Mass layoff notice"
    ],
    
    employmentTypes: [
      {
        type: "At-Will Employment",
        description: "Standard employment relationship, terminable by either party without cause"
      },
      {
        type: "Contract Employment",
        description: "Fixed-term agreements with specific terms and conditions"
      },
      {
        type: "Independent Contractor",
        description: "1099 classification with no employment benefits or protections"
      }
    ],
    
    mandatoryBenefits: [
      "Social Security - 6.2% employer contribution (on wages up to $160,200 in 2023)",
      "Medicare - 1.45% employer contribution (no wage cap)",
      "Federal Unemployment Tax (FUTA) - 0.6% on first $7,000 of wages",
      "State Unemployment Insurance - Varies by state (0.5% - 6%+)",
      "Workers' Compensation - Required in most states, rates vary by industry",
      "Family and Medical Leave - Unpaid leave for eligible employees (50+ employee companies)"
    ],
    
    payrollTax: {
      threshold: "No threshold - applies to all wages",
      rates: "7.65% (6.2% Social Security + 1.45% Medicare)",
      notes: "Additional 0.9% Medicare tax on high earners. State taxes vary significantly."
    },
    
    workersComp: {
      required: "Required in 49 states (Texas is exception)",
      rates: "0.75% - 4%+ of wages depending on industry risk classification",
      provider: "State funds, private insurers, or self-insurance"
    },
    
    compliance: [
      "Form I-9 employment eligibility verification for all employees",
      "Equal Employment Opportunity (EEO) poster display required",
      "State-specific wage and hour law compliance",
      "Workplace safety (OSHA) standards and reporting",
      "State unemployment insurance registration and reporting"
    ],
    
    termination: {
      notice: "Not required for at-will employment (unless contractually specified)",
      severance: "Not legally required (unless contractually specified)",
      unfairDismissal: "Limited protections - primarily discrimination-based claims"
    }
  }
};
