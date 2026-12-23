/** Employment guide: Vietnam. */
export const vietnam = {
  id: "vietnam",
  name: "Vietnam",
  flag: "🇻🇳",
  currency: "VND",
  minWage: "4.42-6.20 million VND/month (varies by region)",
  workingHours: "8 hours/day, 48 hours/week",
  funFact: "Vietnam has emerged as a major manufacturing hub, especially for electronics and textiles. The country mandates that all companies establish trade unions, making it unique in requiring worker representation as part of employment compliance.",
  image: (
    <svg viewBox="0 0 400 300" className="w-full h-48 rounded-lg">
      <defs>
        <linearGradient id="vnskyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#87CEEB" />
          <stop offset="100%" stopColor="#E0F6FF" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#vnskyGrad)" />
      <path d="M0 180 Q100 160 200 180 Q300 160 400 180 L400 300 L0 300 Z" fill="#228B22" />
      <path d="M50 160 Q100 140 150 160 Q200 140 250 160 Q300 140 350 160 L350 180 L50 180 Z" fill="#32CD32" />
      <circle cx="80" cy="100" r="30" fill="#006400" />
      <circle cx="180" cy="80" r="25" fill="#228B22" />
      <circle cx="280" cy="110" r="20" fill="#32CD32" />
      <circle cx="350" cy="90" r="15" fill="#228B22" />
      <rect x="75" y="70" width="10" height="60" fill="#654321" />
      <rect x="175" y="55" width="10" height="50" fill="#8B4513" />
      <rect x="275" y="90" width="10" height="40" fill="#654321" />
      <rect x="345" y="75" width="10" height="30" fill="#8B4513" />
      <path d="M100 200 L140 170 L180 200 L100 200" fill="#FF6B35" />
      <path d="M220 210 L260 180 L300 210 L220 210" fill="#FF4500" />
      <circle cx="50" cy="50" r="20" fill="#FFD700" />
      <path d="M0 240 Q200 230 400 240 L400 260 L0 260 Z" fill="#4169E1" />
      <rect x="120" y="190" width="30" height="50" fill="#8B4513" />
      <rect x="130" y="180" width="10" height="10" fill="#654321" />
      <path d="M110 220 L125 205 L140 220 L110 220" fill="#DC143C" />
    </svg>
  ),
  guide: {
    overview: "Vietnam's Labor Code provides comprehensive worker protections with emphasis on social insurance and collective bargaining. The system includes mandatory trade union participation and strong job security provisions for permanent employees.",
    
    keyLaws: [
      "Labor Code (Law 45/2019) - Comprehensive employment legislation",
      "Law on Social Insurance (Law 58/2014) - Social security benefits",
      "Law on Trade Union (Law 12/2012) - Worker representation and collective bargaining",
      "Law on Occupational Safety and Health (Law 84/2015) - Workplace safety",
      "Law on Employment (Law 38/2013) - Employment promotion and job placement"
    ],
    
    employmentTypes: [
      {
        type: "Indefinite-term Contract",
        description: "Permanent employment with comprehensive protections and benefits"
      },
      {
        type: "Definite-term Contract", 
        description: "Fixed-term contracts (12-36 months) with renewal limitations"
      },
      {
        type: "Seasonal/Specific Work Contract",
        description: "Employment for seasonal work or specific tasks under 12 months"
      }
    ],
    
    mandatoryBenefits: [
      "Social Insurance - 17.5% employer contribution (sickness, maternity, retirement)",
      "Health Insurance - 3% employer contribution",
      "Unemployment Insurance - 1% employer contribution",
      "Trade Union Fund - 2% of total wage fund for trade union activities",
      "Annual Leave - 12 days minimum, increasing with dangerous/harsh conditions",
      "Public Holidays - 10 public holidays plus traditional holidays",
      "Overtime Pay - 150%-300% depending on time (weekday/weekend/holiday)",
      "13th Month Bonus - Common practice (often contractually required)"
    ],
    
    payrollTax: {
      threshold: "11 million VND/month (personal income tax exemption)",
      rates: "Progressive rates from 5% to 35% on employee income",
      notes: "Employer withholds and remits personal income tax monthly"
    },
    
    workersComp: {
      required: "Occupational accident and disease insurance included in social insurance",
      rates: "Included in 17.5% social insurance contribution",
      provider: "Vietnam Social Security agency"
    },
    
    compliance: [
      "Social insurance, health insurance, and unemployment insurance registration",
      "Trade union establishment or fee payment",
      "Labor contract registration with local authorities",
      "Monthly and annual social insurance and tax reporting",
      "Workplace safety and health regulation compliance"
    ],
    
    termination: {
      notice: "30-45 days depending on contract type and reason",
      severance: "0.5-1 month salary per year of service (depending on reason)",
      unfairDismissal: "Strong job security - specific grounds and procedures required"
    }
  }
};
