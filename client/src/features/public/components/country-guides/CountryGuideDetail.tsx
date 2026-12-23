import type { Dispatch, SetStateAction } from "react";
import {
  ArrowLeft,
  DollarSign,
  Clock,
  Globe,
  FileText,
  Shield,
  Users,
  Building2,
  AlertCircle,
} from "lucide-react";
import { Navigation } from "@/components/layout/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CountryGuide } from "@/features/public/lib/country-guides";

/** One country's employment guide. */
export function CountryGuideDetail({
  setSelectedCountry,
  country,
}: {
  setSelectedCountry: Dispatch<SetStateAction<string | null>>;
  country: CountryGuide;
}) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 via-white to-accent-50">
      <Navigation />
      <div className="container mx-auto px-4 py-8">
        {/* Back Navigation */}
        <div className="mb-8">
          <Button 
            variant="ghost" 
            onClick={() => setSelectedCountry(null)}
            className="text-primary-600 hover:text-primary-700"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Country Guides
          </Button>
        </div>

        {/* Country Header */}
        <div className="text-center mb-12">
          <div className="mb-6">
            {country.image}
          </div>
          <div className="text-6xl mb-4">{country.flag}</div>
          <h1 className="text-4xl md:text-5xl font-bold text-secondary-900 mb-4">{country.name}</h1>
          <p className="text-xl text-secondary-600 max-w-3xl mx-auto mb-8">
            Comprehensive employment guide covering laws, benefits, compliance, and best practices
          </p>
      
          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-4xl mx-auto">
            <Card className="border-primary-200">
              <CardContent className="p-4 text-center">
                <DollarSign className="w-8 h-8 text-primary-600 mx-auto mb-2" />
                <div className="font-semibold text-secondary-900">Minimum Wage</div>
                <div className="text-sm text-secondary-600">{country.minWage}</div>
              </CardContent>
            </Card>
            <Card className="border-accent-200">
              <CardContent className="p-4 text-center">
                <Clock className="w-8 h-8 text-accent-600 mx-auto mb-2" />
                <div className="font-semibold text-secondary-900">Working Hours</div>
                <div className="text-sm text-secondary-600">{country.workingHours}</div>
              </CardContent>
            </Card>
            <Card className="border-secondary-200">
              <CardContent className="p-4 text-center">
                <Globe className="w-8 h-8 text-secondary-600 mx-auto mb-2" />
                <div className="font-semibold text-secondary-900">Currency</div>
                <div className="text-sm text-secondary-600">{country.currency}</div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Content Sections */}
        <div className="space-y-8">
          {/* Fun Fact */}
          <Card className="border-accent-200 bg-gradient-to-r from-accent-50 to-accent-100">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <div className="text-2xl">💡</div>
                Fun Fact
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-secondary-700 leading-relaxed font-medium">{country.funFact}</p>
            </CardContent>
          </Card>

          {/* Overview */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-primary-600" />
                Overview
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-secondary-700 leading-relaxed">{country.guide.overview}</p>
            </CardContent>
          </Card>

          {/* Key Laws */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-primary-600" />
                Key Employment Laws
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3">
                {country.guide.keyLaws.map((law: string, index: number) => (
                  <li key={index} className="flex items-start gap-3">
                    <div className="w-2 h-2 bg-primary-600 rounded-full mt-2 flex-shrink-0"></div>
                    <span className="text-secondary-700">{law}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {/* Employment Types */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="w-5 h-5 text-primary-600" />
                Employment Types
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {country.guide.employmentTypes.map((type: any, index: number) => (
                  <div key={index} className="border border-secondary-200 rounded-lg p-4">
                    <h4 className="font-semibold text-secondary-900 mb-2">{type.type}</h4>
                    <p className="text-sm text-secondary-600">{type.description}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Mandatory Benefits */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-primary-600" />
                Mandatory Benefits & Contributions
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {country.guide.mandatoryBenefits.map((benefit: string, index: number) => (
                  <div key={index} className="flex items-start gap-3 p-3 bg-primary-50 rounded-lg">
                    <div className="w-2 h-2 bg-primary-600 rounded-full mt-2 flex-shrink-0"></div>
                    <span className="text-secondary-700 text-sm">{benefit}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Tax Information */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-primary-600" />
                  Payroll Tax
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <span className="font-semibold text-secondary-900">Threshold:</span>
                  <p className="text-secondary-700">{country.guide.payrollTax.threshold}</p>
                </div>
                <div>
                  <span className="font-semibold text-secondary-900">Rates:</span>
                  <p className="text-secondary-700">{country.guide.payrollTax.rates}</p>
                </div>
                <div>
                  <span className="font-semibold text-secondary-900">Notes:</span>
                  <p className="text-secondary-700">{country.guide.payrollTax.notes}</p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="w-5 h-5 text-primary-600" />
                  Workers' Compensation
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <span className="font-semibold text-secondary-900">Required:</span>
                  <p className="text-secondary-700">{country.guide.workersComp.required}</p>
                </div>
                <div>
                  <span className="font-semibold text-secondary-900">Rates:</span>
                  <p className="text-secondary-700">{country.guide.workersComp.rates}</p>
                </div>
                <div>
                  <span className="font-semibold text-secondary-900">Provider:</span>
                  <p className="text-secondary-700">{country.guide.workersComp.provider}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Compliance Requirements */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-accent-600" />
                Compliance Requirements
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3">
                {country.guide.compliance.map((requirement: string, index: number) => (
                  <li key={index} className="flex items-start gap-3">
                    <div className="w-2 h-2 bg-accent-600 rounded-full mt-2 flex-shrink-0"></div>
                    <span className="text-secondary-700">{requirement}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {/* Termination */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-primary-600" />
                Termination & Dismissal
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <span className="font-semibold text-secondary-900">Notice Periods:</span>
                <p className="text-secondary-700">{country.guide.termination.notice}</p>
              </div>
              <div>
                <span className="font-semibold text-secondary-900">Severance Pay:</span>
                <p className="text-secondary-700">{country.guide.termination.severance}</p>
              </div>
              <div>
                <span className="font-semibold text-secondary-900">Unfair Dismissal Protection:</span>
                <p className="text-secondary-700">{country.guide.termination.unfairDismissal}</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
