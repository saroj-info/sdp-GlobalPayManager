/** Employment guide: New Zealand. */
export const newZealand = {
  id: "new-zealand",
  name: "New Zealand", 
  flag: "🇳🇿",
  currency: "NZD",
  minWage: "NZ$22.70/hour",
  workingHours: "40 hours/week",
  funFact: "New Zealand was the first country in the world to give women the right to vote (1893) and has consistently ranked among the top countries for work-life balance and employee rights.",
  image: (
    <svg viewBox="0 0 400 300" className="w-full h-48 rounded-lg">
      <defs>
        <linearGradient id="nzskyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#87CEEB" />
          <stop offset="100%" stopColor="#E0F6FF" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#nzskyGrad)" />
      <path d="M0 200 Q100 180 200 200 Q300 180 400 200 L400 300 L0 300 Z" fill="#228B22" />
      <path d="M50 180 Q100 160 150 180 Q200 160 250 180 Q300 160 350 180 L350 220 L50 220 Z" fill="#32CD32" />
      <circle cx="80" cy="120" r="40" fill="#006400" />
      <circle cx="200" cy="100" r="35" fill="#228B22" />
      <circle cx="320" cy="140" r="30" fill="#32CD32" />
      <rect x="75" y="80" width="10" height="80" fill="#8B4513" />
      <rect x="195" y="65" width="10" height="70" fill="#654321" />
      <rect x="315" y="110" width="10" height="60" fill="#8B4513" />
      <path d="M150 250 L180 220 L210 250 L150 250" fill="#FF6B35" />
      <path d="M250 270 L280 240 L310 270 L250 270" fill="#FF4500" />
      <circle cx="350" cy="50" r="20" fill="#FFD700" />
    </svg>
  ),
  guide: {
    overview: "New Zealand's employment law emphasizes good faith relationships between employers and employees. The Employment Relations Act 2000 provides a framework that balances flexibility with protection, requiring genuine consultation and fair treatment.",
    
    keyLaws: [
      "Employment Relations Act 2000 - Primary employment legislation",
      "Health and Safety at Work Act 2015 - Workplace safety requirements",
      "Human Rights Act 1993 - Anti-discrimination protections",
      "Holidays Act 2003 - Leave entitlements and public holidays",
      "Minimum Wage Act 1983 - Minimum wage requirements"
    ],
    
    employmentTypes: [
      {
        type: "Permanent Employment",
        description: "Ongoing employment with full entitlements and job security protections"
      },
      {
        type: "Fixed-term Employment",
        description: "Employment for specific period or project with genuine reasons required"
      },
      {
        type: "Casual Employment", 
        description: "No guaranteed hours, employed as needed with 8% holiday pay"
      }
    ],
    
    mandatoryBenefits: [
      "KiwiSaver - 3% employer contribution (if employee enrolled)",
      "Annual Holidays - 4 weeks paid leave after 12 months service",
      "Public Holidays - 11 national public holidays (paid at time-and-a-half if worked)",
      "Sick Leave - 10 days per year after 6 months employment",
      "Bereavement Leave - 3 days paid leave for immediate family",
      "Parental Leave - 26 weeks paid leave (government-funded) plus unpaid options",
      "ACC Coverage - Accident compensation coverage for all employees"
    ],
    
    payrollTax: {
      threshold: "No payroll tax in New Zealand",
      rates: "N/A",
      notes: "PAYE (Pay As You Earn) income tax deducted from employee wages"
    },
    
    workersComp: {
      required: "ACC (Accident Compensation Corporation) covers all employees",
      rates: "Approximately 1.4% of liable earnings (varies by industry)",
      provider: "Government-administered ACC scheme"
    },
    
    compliance: [
      "Employment agreement required for all employees",
      "Good faith obligations in all employment relationships", 
      "Health and safety due diligence requirements for officers",
      "PAYE and employer monthly schedule filing",
      "ACC employer levy registration and payment"
    ],
    
    termination: {
      notice: "As specified in employment agreement (minimum reasonable notice)",
      severance: "Not required unless contractually specified",
      unfairDismissal: "Strong protections - justified reason and fair process required"
    }
  }
};
