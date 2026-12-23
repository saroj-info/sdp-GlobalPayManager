/** Employment guide: Japan. */
export const japan = {
  id: "japan",
  name: "Japan",
  flag: "🇯🇵",
  currency: "JPY",
  minWage: "¥901/hour (national average)",
  workingHours: "40 hours/week, 8 hours/day",
  funFact: "Japan pioneered many modern employment practices including lifetime employment, quality circles, and 'nemawashi' (consensus building). The concept of 'karoshi' (death from overwork) led to major labor reforms in recent years.",
  image: (
    <svg viewBox="0 0 400 300" className="w-full h-48 rounded-lg">
      <defs>
        <linearGradient id="jpskyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFB6C1" />
          <stop offset="100%" stopColor="#FFF0F5" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#jpskyGrad)" />
      <path d="M150 200 Q200 180 250 200 Q300 180 350 200 L350 300 L150 300 Z" fill="#8B4513" />
      <path d="M160 180 Q200 160 240 180 Q280 160 320 180 L320 200 L160 200 Z" fill="#A0522D" />
      <path d="M170 160 Q200 140 230 160 Q260 140 290 160 L290 180 L170 180 Z" fill="#CD853F" />
      <circle cx="100" cy="120" r="30" fill="#FF69B4" />
      <circle cx="95" cy="115" r="25" fill="#FFB6C1" />
      <circle cx="90" cy="110" r="20" fill="#FFC0CB" />
      <circle cx="300" cy="100" r="25" fill="#FF69B4" />
      <circle cx="295" cy="95" r="20" fill="#FFB6C1" />
      <circle cx="350" cy="80" r="30" fill="#FF1493" />
      <circle cx="345" cy="75" r="25" fill="#FF69B4" />
      <rect x="200" y="60" width="15" height="140" fill="#654321" />
      <path d="M180 80 Q200 60 220 80 Q240 60 260 80 L260 100 L180 100 Z" fill="#228B22" />
      <circle cx="50" cy="50" r="25" fill="#FFD700" />
      <path d="M0 250 Q50 240 100 250 Q150 240 200 250 L200 300 L0 300 Z" fill="#4169E1" />
    </svg>
  ),
  guide: {
    overview: "Japanese employment law emphasizes lifetime employment traditions while adapting to modern flexibility needs. The system provides strong job security protections and comprehensive social insurance coverage with collective bargaining traditions.",
    
    keyLaws: [
      "Labor Standards Act - Working conditions and labor standards",
      "Labor Contract Act - Employment contract regulations",
      "Equal Employment Opportunity Act - Gender equality and discrimination",
      "Worker Dispatching Act - Temporary and contract worker regulations",
      "Industrial Safety and Health Act - Workplace safety requirements"
    ],
    
    employmentTypes: [
      {
        type: "Regular Employment (Seishain)",
        description: "Permanent full-time employment with comprehensive benefits and job security"
      },
      {
        type: "Contract Employment (Keiyaku-shain)",
        description: "Fixed-term contracts with specific terms and limited renewal options"
      },
      {
        type: "Part-time Employment (Paato)",
        description: "Shorter working hours with pro-rata benefits and protections"
      },
      {
        type: "Dispatched Workers (Haken)",
        description: "Temporary workers assigned through staffing agencies"
      }
    ],
    
    mandatoryBenefits: [
      "Social Insurance - Health insurance, welfare pension, employment insurance",
      "Workers' Accident Compensation Insurance - Workplace injury coverage",
      "Employment Insurance - Unemployment benefits (employer: 0.6%, employee: 0.3%)",
      "Annual Paid Leave - Minimum 10 days after 6 months, increasing with tenure",
      "Bonus Payments - Customary semi-annual bonuses (not legally required)",
      "Overtime Premium - 25% for weekdays, 35% for holidays, 25% for late night",
      "Retirement Allowance - Customary lump-sum payment upon retirement"
    ],
    
    payrollTax: {
      threshold: "No payroll tax - income tax withheld from employees",
      rates: "Social insurance contributions approximately 15% of salary",
      notes: "Health insurance, pension, employment insurance shared employer/employee"
    },
    
    workersComp: {
      required: "Workers' Accident Compensation Insurance mandatory",
      rates: "0.25% - 11.8% depending on industry type",
      provider: "Government-administered program"
    },
    
    compliance: [
      "Labor Standards Office registration and reporting",
      "36 Agreement filing for overtime work",
      "Social insurance enrollment for eligible employees",
      "Annual health checkups for all employees",
      "Safety and health management systems for larger workplaces"
    ],
    
    termination: {
      notice: "30 days notice or 30 days average wages in lieu",
      severance: "Retirement allowance customary but not legally required",
      unfairDismissal: "Objective reasonable grounds and social reasonableness required"
    }
  }
};
