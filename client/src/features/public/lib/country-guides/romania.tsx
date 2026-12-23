/** Employment guide: Romania. */
export const romania = {
  id: "romania",
  name: "Romania",
  flag: "🇷🇴",
  currency: "RON",
  minWage: "3,000 RON/month (gross)",
  workingHours: "8 hours/day, 40 hours/week",
  funFact: "Romania transformed from one of Europe's highest-tax countries to one of the most competitive in 2018 by shifting most social contributions from employers to employees, reducing employer costs by over 20%.",
  image: (
    <svg viewBox="0 0 400 300" className="w-full h-48 rounded-lg">
      <defs>
        <linearGradient id="roskyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#4682B4" />
          <stop offset="100%" stopColor="#87CEEB" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#roskyGrad)" />
      <path d="M0 200 Q100 180 200 200 Q300 180 400 200 L400 300 L0 300 Z" fill="#228B22" />
      <path d="M100 120 Q150 80 200 120 Q250 80 300 120 L300 200 L100 200 Z" fill="#8B4513" />
      <path d="M110 130 Q150 90 190 130 Q230 90 270 130 L270 190 L110 190 Z" fill="#A0522D" />
      <rect x="180" y="60" width="40" height="120" fill="#654321" />
      <rect x="190" y="50" width="20" height="10" fill="#8B0000" />
      <rect x="195" y="80" width="10" height="15" fill="#4169E1" />
      <rect x="195" y="110" width="10" height="15" fill="#4169E1" />
      <rect x="185" y="95" width="8" height="8" fill="#FFD700" />
      <rect x="207" y="95" width="8" height="8" fill="#FFD700" />
      <circle cx="80" cy="60" r="20" fill="#FFD700" />
      <path d="M50 180 L100 130 L150 180 L50 180" fill="#FF6B35" />
      <path d="M250 190 L300 140 L350 190 L250 190" fill="#FF4500" />
    </svg>
  ),
  guide: {
    overview: "Romanian employment law follows EU directives while maintaining local specificities. Since 2018, most social contributions shifted to employees, reducing employer costs significantly compared to other EU countries.",
    
    keyLaws: [
      "Labor Code (Law 53/2003) - Primary employment legislation",
      "Law 346/2002 - Occupational health and safety",
      "Government Emergency Ordinance 96/2003 - Maternity and parental leave",
      "Law 76/2002 - Unemployment insurance system",
      "Government Decision 905/2017 - Implementation of labor regulations"
    ],
    
    employmentTypes: [
      {
        type: "Individual Employment Contract",
        description: "Standard permanent employment with indefinite duration"
      },
      {
        type: "Fixed-term Contract",
        description: "Maximum 24 months (36 months in specific cases)"
      },
      {
        type: "Part-time Employment",
        description: "Reduced working hours with pro-rata benefits"
      }
    ],
    
    mandatoryBenefits: [
      "Work Insurance Contribution - 2.25% employer contribution",
      "Annual Leave - Minimum 20 working days (25 days for university graduates)",
      "Public Holidays - 15 public holidays per year",
      "Sick Leave - First 5 days paid by employer, remainder by health insurance",
      "Maternity Leave - 126 days with 85% of gross salary",
      "Meal Vouchers - Tax-efficient benefit (RON 20-30/day common)",
      "Transportation Allowance - Common benefit for commuting costs"
    ],
    
    payrollTax: {
      threshold: "No payroll tax - income tax on employees",
      rates: "10% flat income tax rate. Employee social contributions ~35%",
      notes: "Significant reduction in employer costs since 2018 tax reforms"
    },
    
    workersComp: {
      required: "Work accident and occupational disease insurance",
      rates: "Between 0.15% and 0.85% depending on risk class",
      provider: "Private insurance companies authorized by ASF"
    },
    
    compliance: [
      "Individual employment contract registration in REVISAL",
      "Monthly salary declarations and social contribution payments",
      "Annual fiscal declarations and reporting",
      "Occupational health and safety documentation",
      "GDPR compliance for employee personal data"
    ],
    
    termination: {
      notice: "20 working days for employees, 45 days for management",
      severance: "1-6 months compensation depending on cause and length of service",
      unfairDismissal: "Protection against unjustified dismissal with compensation rights"
    }
  }
};
