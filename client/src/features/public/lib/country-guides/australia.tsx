/** Employment guide: Australia. */
export const australia = {
  id: "australia",
  name: "Australia",
  flag: "🇦🇺",
  currency: "AUD",
  minWage: "A$23.23/hour",
  workingHours: "38 hours/week",
  funFact: "Australia has one of the highest minimum wages in the world and was the first country to introduce the 8-hour working day in 1856, inspiring the global labor movement.",
  image: (
    <svg viewBox="0 0 400 300" className="w-full h-48 rounded-lg">
      <defs>
        <linearGradient id="ausskyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#87CEEB" />
          <stop offset="100%" stopColor="#E0F6FF" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#ausskyGrad)" />
      <circle cx="60" cy="60" r="25" fill="#FFD700" />
      <path d="M150 250 Q200 200 250 250 Q300 200 350 250 L350 300 L150 300 Z" fill="#FF6B35" />
      <rect x="50" y="200" width="80" height="100" fill="#8B4513" />
      <rect x="60" y="180" width="60" height="20" fill="#654321" />
      <circle cx="320" cy="180" r="15" fill="#808080" />
      <circle cx="300" cy="190" r="12" fill="#A0A0A0" />
      <path d="M200 280 L220 260 L240 280 L200 280" fill="#228B22" />
      <path d="M180 285 L200 265 L220 285 L180 285" fill="#32CD32" />
    </svg>
  ),
  guide: {
    overview: "Australia has one of the most comprehensive employment law frameworks globally, governed by the Fair Work Act 2009. The system balances flexibility with strong worker protections through modern awards, enterprise agreements, and the National Employment Standards.",
    
    keyLaws: [
      "Fair Work Act 2009 - Primary employment legislation",
      "Work Health and Safety Act 2011 - Workplace safety requirements", 
      "Age Discrimination Act 2004 - Protects against age-based discrimination",
      "Disability Discrimination Act 1992 - Ensures equal employment opportunities",
      "Sex Discrimination Act 1984 - Prohibits gender-based discrimination"
    ],
    
    employmentTypes: [
      {
        type: "Permanent Full-time",
        description: "Standard employment with ongoing entitlements, typically 38 hours per week"
      },
      {
        type: "Permanent Part-time", 
        description: "Regular ongoing employment with pro-rata entitlements, fewer than 38 hours"
      },
      {
        type: "Casual",
        description: "No guaranteed hours, 25% casual loading in lieu of leave entitlements"
      },
      {
        type: "Fixed-term Contract",
        description: "Employment for a specific period or project with defined end date"
      }
    ],
    
    mandatoryBenefits: [
      "Superannuation - 11.5% employer contribution (increasing to 12% by 2025)",
      "Annual Leave - 4 weeks paid leave per year",
      "Personal/Carer's Leave - 10 days per year (cumulative)",
      "Long Service Leave - Varies by state (typically 8.67-13 weeks after 10-15 years)",
      "Public Holidays - 10 national holidays plus state-specific days",
      "Parental Leave - 12 months unpaid leave (plus government parental pay)",
      "Redundancy Pay - Based on years of service for eligible employees"
    ],
    
    payrollTax: {
      threshold: "Varies by state (A$650,000 - A$2.2M)",
      rates: "4.0% - 6.85% depending on state and payroll amount",
      notes: "Calculated on annual Australian taxable wages across all states"
    },
    
    workersComp: {
      required: "Yes - mandatory for all employees",
      rates: "0.5% - 15% of wages depending on industry classification",
      provider: "State-based schemes (WorkCover, WorkSafe, etc.)"
    },
    
    compliance: [
      "Single Touch Payroll (STP) reporting required for all employers",
      "Modern Award or Enterprise Agreement compliance mandatory",
      "Work Health and Safety policies and training required",
      "Anti-discrimination and harassment policies required",
      "Workplace injury reporting within specified timeframes"
    ],
    
    termination: {
      notice: "1-5 weeks depending on length of service and age",
      severance: "Redundancy pay if position eliminated (2-16 weeks pay)",
      unfairDismissal: "Protection against unfair dismissal after 6 months employment"
    }
  }
};
