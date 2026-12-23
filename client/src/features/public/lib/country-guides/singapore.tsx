/** Employment guide: Singapore. */
export const singapore = {
  id: "singapore",
  name: "Singapore",
  flag: "🇸🇬",
  currency: "SGD",
  minWage: "No statutory minimum wage",
  workingHours: "44 hours/week maximum",
  funFact: "Singapore has no minimum wage but maintains high salary standards through market forces and the Progressive Wage Model. The city-state is ranked #1 globally for ease of doing business and has one of the world's most efficient labor markets.",
  image: (
    <svg viewBox="0 0 400 300" className="w-full h-48 rounded-lg">
      <defs>
        <linearGradient id="sgskyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#00BFFF" />
          <stop offset="100%" stopColor="#87CEEB" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#sgskyGrad)" />
      <rect x="80" y="80" width="50" height="220" fill="#C0C0C0" />
      <rect x="150" y="60" width="60" height="240" fill="#A9A9A9" />
      <rect x="230" y="40" width="70" height="260" fill="#808080" />
      <rect x="320" y="70" width="55" height="230" fill="#696969" />
      <rect x="85" y="70" width="10" height="10" fill="#FFD700" />
      <rect x="105" y="85" width="10" height="10" fill="#FFD700" />
      <rect x="125" y="100" width="10" height="10" fill="#FFD700" />
      <rect x="155" y="50" width="15" height="15" fill="#FFD700" />
      <rect x="185" y="65" width="15" height="15" fill="#FFD700" />
      <rect x="240" y="30" width="20" height="20" fill="#FFD700" />
      <rect x="270" y="45" width="20" height="20" fill="#FFD700" />
      <rect x="330" y="60" width="15" height="15" fill="#FFD700" />
      <circle cx="50" cy="50" r="20" fill="#FFD700" />
      <path d="M0 280 Q100 270 200 280 Q300 270 400 280 L400 300 L0 300 Z" fill="#4169E1" />
      <circle cx="100" cy="285" r="3" fill="#FFD700" />
      <circle cx="200" cy="285" r="3" fill="#FFD700" />
      <circle cx="300" cy="285" r="3" fill="#FFD700" />
    </svg>
  ),
  guide: {
    overview: "Singapore's employment framework emphasizes flexibility and competitiveness while providing essential worker protections. The system distinguishes between different worker categories with varying entitlements based on salary levels.",
    
    keyLaws: [
      "Employment Act - Covers employees earning up to S$4,500/month",
      "Industrial Relations Act - Trade union and collective bargaining rights",
      "Child Development Co-Savings Act - Maternity and childcare leave",
      "Workplace Safety and Health Act - Occupational safety requirements",
      "Retirement and Re-employment Act - Age discrimination and retirement"
    ],
    
    employmentTypes: [
      {
        type: "Local Employee",
        description: "Singapore citizens and permanent residents with full entitlements"
      },
      {
        type: "Foreign Employee (Work Permit)",
        description: "Lower-skilled foreign workers with basic protections"
      },
      {
        type: "Foreign Employee (S Pass/Employment Pass)",
        description: "Skilled foreign workers with standard employment protections"
      }
    ],
    
    mandatoryBenefits: [
      "CPF (Central Provident Fund) - 17% employer contribution for citizens/PRs under 55",
      "Skills Development Levy - 0.25% on monthly wages up to S$5,000",
      "Annual Leave - Varies (7-14 days minimum under Employment Act)",
      "Sick Leave - 14-60 days depending on service length",
      "Maternity Leave - 16 weeks paid leave (12 weeks government, 4 weeks employer)",
      "Paternity Leave - 2 weeks paid leave for fathers",
      "Public Holidays - 11 gazetted public holidays"
    ],
    
    payrollTax: {
      threshold: "No payroll tax - individual income tax system",
      rates: "Progressive rates from 0% to 22% (residents) or flat 15-22% (non-residents)",
      notes: "No CPF for most foreign workers on Employment Pass"
    },
    
    workersComp: {
      required: "Work injury compensation insurance for all employees",
      rates: "Varies by industry risk classification and insurer",
      provider: "Private insurance companies"
    },
    
    compliance: [
      "Ministry of Manpower (MOM) work pass and quota compliance",
      "CPF contributions for eligible employees",
      "Skills Development Levy payment",
      "Itemized payslips and Key Employment Terms (KET) documentation",
      "Workplace Safety and Health risk management"
    ],
    
    termination: {
      notice: "Varies by contract and service length (typically 1-3 months)",
      severance: "Not statutorily required (unless contractually specified)",
      unfairDismissal: "Limited protections - primarily procedural requirements"
    }
  }
};
