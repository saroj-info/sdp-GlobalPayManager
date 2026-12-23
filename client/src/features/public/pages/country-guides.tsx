import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Navigation } from "@/components/layout/navigation";
import { ArrowLeft, FileText, Clock, DollarSign, Shield, AlertCircle } from "lucide-react";
import { Link } from "wouter";
import { COUNTRIES } from "@/features/public/lib/country-guides";
import { CountryGuideDetail } from "@/features/public/components/country-guides/CountryGuideDetail";
import { CasualEmploymentGuide } from "@/features/public/components/country-guides/CasualEmploymentGuide";

export default function CountryGuides() {
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null);

  if (selectedCountry) {
    const country = COUNTRIES.find(c => c.id === selectedCountry);
    if (!country) return null;
    return (
      <CountryGuideDetail setSelectedCountry={setSelectedCountry} country={country} />
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 via-white to-accent-50">
      <Navigation />
      <div className="container mx-auto px-4 py-8">
        {/* Back to Resources */}
        <div className="mb-8">
          <Link href="/resources">
            <Button variant="ghost" className="text-primary-600 hover:text-primary-700">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Resources
            </Button>
          </Link>
        </div>

        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-4xl md:text-5xl font-bold text-secondary-900 mb-6">Country Employment Guides</h1>
          <p className="text-xl text-secondary-600 max-w-3xl mx-auto">
            Comprehensive employment guides covering laws, regulations, mandatory benefits, and compliance requirements for 17 countries.
          </p>
        </div>

        {/* Country Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {COUNTRIES.map((country: any) => (
            <Card 
              key={country.id}
              className="border-secondary-200 shadow-lg hover:shadow-xl transition-all duration-200 cursor-pointer group"
              onClick={() => setSelectedCountry(country.id)}
            >
              <CardContent className="p-6 text-center">
                <div className="text-4xl mb-4 group-hover:scale-110 transition-transform duration-200">
                  {country.flag}
                </div>
                <h3 className="text-lg font-bold text-secondary-900 mb-2 group-hover:text-primary-600 transition-colors">
                  {country.name}
                </h3>
                <div className="space-y-2 text-sm text-secondary-600">
                  <div className="flex items-center justify-center gap-2">
                    <DollarSign className="w-4 h-4" />
                    <span>{country.currency}</span>
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    <Clock className="w-4 h-4" />
                    <span>{country.workingHours}</span>
                  </div>
                </div>
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="mt-4 group-hover:bg-primary-600 group-hover:text-white group-hover:border-primary-600 transition-colors"
                >
                  View Guide
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Features */}
        <div className="mt-16 text-center">
          <h2 className="text-2xl font-bold text-secondary-900 mb-8">What's Included in Each Guide</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <Card className="border-primary-200">
              <CardContent className="p-6 text-center">
                <Shield className="w-8 h-8 text-primary-600 mx-auto mb-3" />
                <h3 className="font-semibold text-secondary-900 mb-2">Employment Laws</h3>
                <p className="text-sm text-secondary-600">Key legislation and regulatory framework</p>
              </CardContent>
            </Card>
            <Card className="border-accent-200">
              <CardContent className="p-6 text-center">
                <DollarSign className="w-8 h-8 text-accent-600 mx-auto mb-3" />
                <h3 className="font-semibold text-secondary-900 mb-2">Mandatory Benefits</h3>
                <p className="text-sm text-secondary-600">Required employer contributions and benefits</p>
              </CardContent>
            </Card>
            <Card className="border-secondary-200">
              <CardContent className="p-6 text-center">
                <AlertCircle className="w-8 h-8 text-secondary-600 mx-auto mb-3" />
                <h3 className="font-semibold text-secondary-900 mb-2">Compliance</h3>
                <p className="text-sm text-secondary-600">Registration, reporting, and ongoing requirements</p>
              </CardContent>
            </Card>
            <Card className="border-primary-200">
              <CardContent className="p-6 text-center">
                <FileText className="w-8 h-8 text-primary-600 mx-auto mb-3" />
                <h3 className="font-semibold text-secondary-900 mb-2">Best Practices</h3>
                <p className="text-sm text-secondary-600">Termination procedures and worker protections</p>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Casual Employment Comparative Guide */}
        <CasualEmploymentGuide />
      </div>
    </div>
  );
}