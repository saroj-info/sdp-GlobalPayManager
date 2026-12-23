/** Employment guide: Philippines. */
export const philippines = {
  id: "philippines",
  name: "Philippines",
  flag: "🇵🇭",
  currency: "PHP",
  minWage: "₱537-₱610/day (varies by region)",
  workingHours: "8 hours/day, 48 hours/week",
  funFact: "The Philippines is the world's leading destination for Business Process Outsourcing (BPO), handling over 1.3 million jobs. Filipino workers are known for their excellent English skills and strong work ethic.",
  image: (
    <svg viewBox="0 0 400 300" className="w-full h-48 rounded-lg">
      <defs>
        <linearGradient id="phskyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#00BFFF" />
          <stop offset="100%" stopColor="#87CEEB" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#phskyGrad)" />
      <path d="M0 200 Q200 180 400 200 L400 300 L0 300 Z" fill="#4169E1" />
      <circle cx="80" cy="170" r="15" fill="#00FF7F" />
      <circle cx="120" cy="175" r="12" fill="#32CD32" />
      <circle cx="160" cy="170" r="10" fill="#228B22" />
      <circle cx="200" cy="175" r="8" fill="#006400" />
      <circle cx="240" cy="170" r="15" fill="#00FF7F" />
      <circle cx="280" cy="175" r="12" fill="#32CD32" />
      <circle cx="320" cy="170" r="10" fill="#228B22" />
      <path d="M60 150 L100 120 L140 150 L60 150" fill="#FF6B35" />
      <path d="M180 160 L220 130 L260 160 L180 160" fill="#FF4500" />
      <path d="M300 155 L340 125 L380 155 L300 155" fill="#FF6B35" />
      <rect x="95" y="100" width="10" height="50" fill="#654321" />
      <rect x="215" y="110" width="10" height="50" fill="#8B4513" />
      <rect x="335" y="105" width="10" height="50" fill="#654321" />
      <circle cx="350" cy="40" r="20" fill="#FFD700" />
      <path d="M50 220 Q100 210 150 220 Q200 210 250 220 Q300 210 350 220 L350 240 L50 240 Z" fill="#FFE4B5" />
    </svg>
  ),
  guide: {
    overview: "The Philippines Labor Code provides comprehensive worker protections with mandatory benefits and strict termination procedures. The system emphasizes social protection through government programs and strong job security provisions.",
    
    keyLaws: [
      "Labor Code of the Philippines (Presidential Decree 442) - Primary employment law",
      "Social Security Act - SSS coverage and benefits",
      "National Health Insurance Act - PhilHealth coverage",
      "Migrant Workers Act - Protection for overseas workers",
      "Anti-Sexual Harassment Act - Workplace harassment prevention"
    ],
    
    employmentTypes: [
      {
        type: "Regular Employment",
        description: "Permanent employment with full benefits and security of tenure"
      },
      {
        type: "Probationary Employment",
        description: "6-month trial period (except skilled positions - 3 months)"
      },
      {
        type: "Project Employment",
        description: "Employment for specific project or undertaking with defined duration"
      },
      {
        type: "Seasonal Employment",
        description: "Work during specific seasons with advance notice of start/end"
      }
    ],
    
    mandatoryBenefits: [
      "SSS (Social Security System) - 9.5% employer contribution",
      "PhilHealth - 3% employer contribution (shared with employee)",
      "Pag-IBIG Fund - 2% employer contribution",
      "13th Month Pay - Mandatory additional month's salary by December 24",
      "Service Incentive Leave - 5 days paid leave after 1 year service",
      "Overtime Pay - 25% premium for work beyond 8 hours",
      "Night Shift Differential - 10% of regular wage for 10 PM - 6 AM work",
      "Holiday Pay - Premium rates for regular and special holidays"
    ],
    
    payrollTax: {
      threshold: "No payroll tax - withholding tax on compensation",
      rates: "Progressive rates from 0% to 35% on employee income",
      notes: "Employer responsible for accurate withholding and remittance"
    },
    
    workersComp: {
      required: "Employees' Compensation Program under SSS/GSIS",
      rates: "Included in SSS contributions (no separate premium)",
      provider: "Government-administered program"
    },
    
    compliance: [
      "Department of Labor and Employment (DOLE) registration",
      "BIR registration for tax withholding obligations",
      "Monthly remittance of SSS, PhilHealth, and Pag-IBIG contributions",
      "Annual filing of Alphalist of employees with BIR",
      "Occupational safety and health program implementation"
    ],
    
    termination: {
      notice: "30 days written notice (or pay in lieu) for authorized causes",
      severance: "Separation pay for authorized causes (1/2 month to 1 month per year)",
      unfairDismissal: "Strong job security - just or authorized cause required"
    }
  }
};
