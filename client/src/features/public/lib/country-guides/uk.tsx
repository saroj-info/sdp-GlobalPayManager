/** Employment guide: United Kingdom. */
export const uk = {
  id: "uk",
  name: "United Kingdom",
  flag: "🇬🇧",
  currency: "GBP",
  minWage: "£10.42/hour (National Living Wage 23+)",
  workingHours: "48 hours/week maximum (Working Time Regulations)",
  funFact: "The UK pioneered the modern concept of workers' rights during the Industrial Revolution. Today, it's a leader in flexible working arrangements with a legal 'right to request' flexible working from day one of employment.",
  image: (
    <svg viewBox="0 0 400 300" className="w-full h-48 rounded-lg">
      <defs>
        <linearGradient id="ukskyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#708090" />
          <stop offset="100%" stopColor="#D3D3D3" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#ukskyGrad)" />
      <circle cx="80" cy="80" r="15" fill="#F0F8FF" opacity="0.8" />
      <circle cx="120" cy="60" r="20" fill="#F0F8FF" opacity="0.7" />
      <circle cx="160" cy="70" r="18" fill="#F0F8FF" opacity="0.8" />
      <circle cx="200" cy="50" r="22" fill="#F0F8FF" opacity="0.6" />
      <circle cx="240" cy="65" r="16" fill="#F0F8FF" opacity="0.8" />
      <circle cx="280" cy="55" r="19" fill="#F0F8FF" opacity="0.7" />
      <circle cx="320" cy="75" r="17" fill="#F0F8FF" opacity="0.8" />
      <path d="M0 200 Q100 180 200 200 Q300 180 400 200 L400 300 L0 300 Z" fill="#228B22" />
      <rect x="100" y="120" width="40" height="80" fill="#8B4513" />
      <rect x="110" y="110" width="20" height="10" fill="#654321" />
      <rect x="115" y="140" width="8" height="12" fill="#4169E1" />
      <rect x="125" y="140" width="8" height="12" fill="#4169E1" />
      <rect x="115" y="155" width="18" height="8" fill="#654321" />
      <rect x="200" y="130" width="60" height="70" fill="#A0522D" />
      <rect x="210" y="120" width="40" height="10" fill="#654321" />
      <rect x="215" y="150" width="10" height="15" fill="#4169E1" />
      <rect x="235" y="150" width="10" height="15" fill="#4169E1" />
      <circle cx="350" cy="100" r="25" fill="#FFD700" opacity="0.5" />
    </svg>
  ),
  guide: {
    overview: "UK employment law provides comprehensive worker protections through statute and common law. Post-Brexit changes have maintained EU-derived rights while developing distinct British approaches to employment relations.",
    
    keyLaws: [
      "Employment Rights Act 1996 - Core employment protections",
      "Equality Act 2010 - Anti-discrimination and equal pay",
      "Working Time Regulations 1998 - Hours, breaks, and holiday entitlements", 
      "Trade Union and Labour Relations Act 1992 - Collective bargaining rights",
      "Health and Safety at Work Act 1974 - Workplace safety duties"
    ],
    
    employmentTypes: [
      {
        type: "Employee",
        description: "Full employment rights and protections under employment contract"
      },
      {
        type: "Worker", 
        description: "Intermediate status with some rights (minimum wage, holidays) but not full protection"
      },
      {
        type: "Self-employed/Contractor",
        description: "No employment rights - commercial relationship only"
      }
    ],
    
    mandatoryBenefits: [
      "Employer National Insurance - 13.8% on earnings above £175/week",
      "Apprenticeship Levy - 0.5% of annual payroll above £3 million",
      "Auto-enrolment Pension - Minimum 3% employer contribution",
      "Statutory Sick Pay - £109.40/week for up to 28 weeks",
      "Annual Leave - 5.6 weeks (28 days) minimum including public holidays",
      "Maternity Pay - 90% of wages for 6 weeks, then £172.48/week for 33 weeks",
      "Paternity Leave - 2 weeks paid leave for partners"
    ],
    
    payrollTax: {
      threshold: "No payroll tax - income tax via PAYE system",
      rates: "20% basic rate, 40% higher rate, 45% additional rate",
      notes: "Employer NI at 13.8% above £175/week threshold"
    },
    
    workersComp: {
      required: "Employers' liability insurance mandatory (minimum £5 million)",
      rates: "Varies by industry and claims history",
      provider: "Private insurance companies"
    },
    
    compliance: [
      "HMRC PAYE registration and Real Time Information (RTI) submission",
      "Auto-enrolment pension scheme compliance",
      "Right to work document checking and retention",
      "Gender pay gap reporting (250+ employees)",
      "IR35 off-payroll working rules compliance"
    ],
    
    termination: {
      notice: "Minimum 1 week after 1 month, increasing to 12 weeks after 12 years",
      severance: "Statutory redundancy pay: 0.5-1.5 weeks per year of service",
      unfairDismissal: "Protection after 2 years service - fair reason and procedure required"
    }
  }
};
