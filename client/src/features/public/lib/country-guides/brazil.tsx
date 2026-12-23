/** Employment guide: Brazil. */
export const brazil = {
  id: "brazil",
  name: "Brazil",
  flag: "🇧🇷",
  currency: "BRL",
  minWage: "R$ 1,320/month",
  workingHours: "44 hours/week maximum",
  funFact: "Brazil has one of the world's most comprehensive labor protection systems, including a mandatory 13th salary, 30-day paid vacation with 1/3 bonus, and an 8% monthly deposit into a workers' severance fund (FGTS) that employees access when terminated.",
  image: (
    <svg viewBox="0 0 400 300" className="w-full h-48 rounded-lg">
      <defs>
        <linearGradient id="brskyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#00BFFF" />
          <stop offset="100%" stopColor="#87CEEB" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#brskyGrad)" />
      <path d="M0 180 Q200 160 400 180 L400 300 L0 300 Z" fill="#228B22" />
      <circle cx="80" cy="100" r="50" fill="#006400" />
      <circle cx="200" cy="80" r="40" fill="#228B22" />
      <circle cx="320" cy="120" r="35" fill="#32CD32" />
      <rect x="75" y="50" width="10" height="100" fill="#8B4513" />
      <rect x="195" y="40" width="10" height="80" fill="#654321" />
      <rect x="315" y="85" width="10" height="70" fill="#8B4513" />
      <path d="M150 200 L200 150 L250 200 L150 200" fill="#FF6B35" />
      <path d="M50 220 L100 170 L150 220 L50 220" fill="#FF4500" />
      <path d="M270 210 L320 160 L370 210 L270 210" fill="#FF6B35" />
      <circle cx="350" cy="50" r="25" fill="#FFD700" />
      <path d="M0 240 Q100 230 200 240 Q300 230 400 240 L400 260 L0 260 Z" fill="#4169E1" />
      <circle cx="100" cy="245" r="3" fill="#FFD700" />
      <circle cx="200" cy="245" r="3" fill="#FFD700" />
      <circle cx="300" cy="245" r="3" fill="#FFD700" />
      <rect x="180" y="160" width="40" height="60" fill="#8B4513" />
      <rect x="190" y="150" width="20" height="10" fill="#654321" />
      <rect x="195" y="180" width="8" height="12" fill="#4169E1" />
      <path d="M170 200 L200 170 L230 200 L170 200" fill="#DC143C" />
    </svg>
  ),
  guide: {
    overview: "Brazilian labor law (CLT) provides extensive worker protections with high social security contributions and mandatory benefits. The system emphasizes formal employment relationships with significant employer obligations and costs.",
    
    keyLaws: [
      "Consolidação das Leis do Trabalho (CLT) - Primary labor legislation",
      "Federal Constitution of 1988 - Constitutional labor rights",
      "Law 8,036/1990 - FGTS (Severance Pay Fund)",
      "Law 8,213/1991 - Social Security benefits",
      "Regulatory Standards (NRs) - Occupational health and safety"
    ],
    
    employmentTypes: [
      {
        type: "CLT Employment",
        description: "Standard employment under CLT with comprehensive benefits and protections"
      },
      {
        type: "Fixed-term Contract",
        description: "Temporary contracts (maximum 2 years) with specific justifications required"
      },
      {
        type: "Apprenticeship",
        description: "Training contracts for youth (14-24 years) with reduced social charges"
      }
    ],
    
    mandatoryBenefits: [
      "INSS (Social Security) - 20% employer contribution on salaries",
      "FGTS (Severance Fund) - 8% monthly deposit in employee account",
      "13th Salary - Additional month's salary paid in two installments",
      "Vacation Bonus - 1/3 additional payment on annual vacation",
      "Annual Vacation - 30 days paid vacation after 12 months",
      "Transportation Voucher - Employer provides/subsidizes commuting costs",
      "Meal Voucher - Common benefit for meals (tax advantages)",
      "RAT (Work Accident Tax) - 1-3% based on company risk level"
    ],
    
    payrollTax: {
      threshold: "No threshold - contributions on all wages",
      rates: "INSS 20% + FGTS 8% + other contributions (~8-10%) = ~36-38% total",
      notes: "Additional contributions: third parties, system S, accident insurance"
    },
    
    workersComp: {
      required: "Work accident insurance through INSS system",
      rates: "RAT contribution: 1%, 2%, or 3% depending on company risk classification",
      provider: "Government-administered INSS system"
    },
    
    compliance: [
      "eSocial digital tax and labor reporting system",
      "Monthly FGTS and INSS payment and reporting",
      "Annual RAIS (employment information) declaration",
      "Occupational health and safety programs (PPRA, PCMSO)",
      "Labor inspection compliance and documentation"
    ],
    
    termination: {
      notice: "30 days advance notice (or payment in lieu)",
      severance: "FGTS balance + 40% penalty, unemployment insurance (if eligible)",
      unfairDismissal: "Stability during pregnancy, work accidents, union representation"
    }
  }
};
