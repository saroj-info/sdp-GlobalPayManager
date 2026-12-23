/** Employment guide: Malaysia. */
export const malaysia = {
  id: "malaysia",
  name: "Malaysia",
  flag: "🇲🇾",
  currency: "MYR",
  minWage: "RM 1,500/month",
  workingHours: "8 hours/day, 48 hours/week",
  funFact: "Malaysia is a leading destination for Islamic finance and Halal business, with Kuala Lumpur serving as a global hub. The country uniquely combines modern employment laws with traditional values, creating a harmonious multicultural workplace environment.",
  image: (
    <svg viewBox="0 0 400 300" className="w-full h-48 rounded-lg">
      <defs>
        <linearGradient id="myskyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#00BFFF" />
          <stop offset="100%" stopColor="#87CEEB" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#myskyGrad)" />
      <path d="M0 200 Q200 180 400 200 L400 300 L0 300 Z" fill="#228B22" />
      <circle cx="100" cy="120" r="40" fill="#006400" />
      <circle cx="200" cy="100" r="35" fill="#228B22" />
      <circle cx="300" cy="130" r="30" fill="#32CD32" />
      <rect x="95" y="80" width="10" height="80" fill="#654321" />
      <rect x="195" y="65" width="10" height="70" fill="#8B4513" />
      <rect x="295" y="100" width="10" height="60" fill="#654321" />
      <path d="M50 180 L100 130 L150 180 L50 180" fill="#FF6B35" />
      <path d="M180 190 L230 140 L280 190 L180 190" fill="#FF4500" />
      <path d="M320 200 L370 150 L400 200 L320 200" fill="#FF6B35" />
      <rect x="150" y="160" width="50" height="80" fill="#8B4513" />
      <rect x="160" y="150" width="30" height="10" fill="#654321" />
      <rect x="165" y="180" width="8" height="12" fill="#4169E1" />
      <rect x="182" y="180" width="8" height="12" fill="#4169E1" />
      <circle cx="350" cy="50" r="20" fill="#FFD700" />
      <path d="M0 220 Q100 210 200 220 Q300 210 400 220 L400 240 L0 240 Z" fill="#FFE4B5" />
    </svg>
  ),
  guide: {
    overview: "Malaysian employment law provides comprehensive worker protections through the Employment Act 1955, with additional industry-specific regulations. The system includes strong social security provisions and emerging digital economy adaptations.",
    
    keyLaws: [
      "Employment Act 1955 - Primary employment legislation for private sector",
      "Industrial Relations Act 1967 - Trade unions and industrial disputes",
      "Employees Provident Fund Act 1991 - Retirement savings scheme",
      "Employment Insurance System Act 2017 - Unemployment benefits",
      "Occupational Safety and Health Act 1994 - Workplace safety"
    ],
    
    employmentTypes: [
      {
        type: "Permanent Employment",
        description: "Ongoing employment with full statutory benefits and protections"
      },
      {
        type: "Contract Employment",
        description: "Fixed-term contracts with specific duration and renewal terms"
      },
      {
        type: "Part-time Employment",
        description: "Reduced hours work with pro-rata entitlements"
      }
    ],
    
    mandatoryBenefits: [
      "EPF (Employees Provident Fund) - 12% employer contribution",
      "SOCSO (Social Security Organisation) - 1.75% employer contribution",
      "EIS (Employment Insurance System) - 0.2% employer contribution", 
      "Human Resource Development Fund - 1% for applicable employers",
      "Annual Leave - 8-16 days depending on service length",
      "Sick Leave - 14-22 days depending on service length and hospitalization",
      "Maternity Leave - 98 days (60 days paid by employer, 38 days by SOCSO)",
      "Public Holidays - 5 national holidays plus state-specific holidays"
    ],
    
    payrollTax: {
      threshold: "No payroll tax - Progressive Comprehensive Tax (PCB) on employees",
      rates: "0% to 30% progressive tax rates on employee income",
      notes: "Employer withholds and remits employee income tax monthly"
    },
    
    workersComp: {
      required: "SOCSO provides employment injury coverage",
      rates: "Included in SOCSO contribution (no separate premium)",
      provider: "Government-administered SOCSO scheme"
    },
    
    compliance: [
      "EPF, SOCSO, and EIS registration and monthly contributions",
      "Human Resource Development Fund registration (if applicable)",
      "Monthly tax deduction (PCB) and annual reporting",
      "Employment Act notice requirements and record keeping",
      "Foreign worker permit and levy compliance"
    ],
    
    termination: {
      notice: "4 weeks for monthly employees, varies for others",
      severance: "Lay-off benefits: 10-20 days pay per year of service",
      unfairDismissal: "Protection through Industrial Relations Act - just cause required"
    }
  }
};
