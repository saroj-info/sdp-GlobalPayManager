import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";

/** Casual and flexible employment, country by country. */
export function CasualEmploymentGuide() {
  return (
    <div className="mt-20">
      <div className="text-center mb-12">
        <h2 className="text-3xl font-bold text-secondary-900 mb-4">Casual & Flexible Employment Guide</h2>
        <p className="text-lg text-secondary-600 max-w-4xl mx-auto">
          Comparative overview of how casual employment, zero-hours contracts, and flexible work arrangements 
          operate across our supported countries. Understanding these differences is crucial for global workforce planning.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6 mb-12">
        {/* Australia */}
        <Card className="border-l-4 border-l-green-500">
          <CardHeader>
            <div className="flex items-center gap-3">
              <span className="text-2xl">🇦🇺</span>
              <CardTitle className="text-lg">Australia</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="bg-green-50 p-3 rounded-lg">
                <p className="text-sm font-semibold text-green-800">Formal Casual Employment</p>
                <p className="text-xs text-green-700">Strong legislative framework</p>
              </div>
              <ul className="text-sm text-secondary-700 space-y-2">
                <li>• No guaranteed hours, can decline shifts</li>
                <li>• 25% casual loading instead of paid leave</li>
                <li>• One of few countries with legislated casual category</li>
                <li>• Termination flexibility for both parties</li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* New Zealand */}
        <Card className="border-l-4 border-l-blue-500">
          <CardHeader>
            <div className="flex items-center gap-3">
              <span className="text-2xl">🇳🇿</span>
              <CardTitle className="text-lg">New Zealand</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="bg-blue-50 p-3 rounded-lg">
                <p className="text-sm font-semibold text-blue-800">Casual Employment Agreements</p>
                <p className="text-xs text-blue-700">Similar to Australia</p>
              </div>
              <ul className="text-sm text-secondary-700 space-y-2">
                <li>• No guaranteed hours, as-needed basis</li>
                <li>• Higher hourly rate instead of leave entitlements</li>
                <li>• 8% holiday pay added on top of wages</li>
                <li>• Flexible employment arrangements</li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* United Kingdom */}
        <Card className="border-l-4 border-l-orange-500">
          <CardHeader>
            <div className="flex items-center gap-3">
              <span className="text-2xl">🇬🇧</span>
              <CardTitle className="text-lg">United Kingdom</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="bg-orange-50 p-3 rounded-lg">
                <p className="text-sm font-semibold text-orange-800">Zero-Hours Contracts</p>
                <p className="text-xs text-orange-700">Controversial but legal</p>
              </div>
              <ul className="text-sm text-secondary-700 space-y-2">
                <li>• No guarantee of work hours</li>
                <li>• Employer calls when needed</li>
                <li>• Entitled to annual leave and minimum wage</li>
                <li>• Job insecurity concerns</li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* United States */}
        <Card className="border-l-4 border-l-red-500">
          <CardHeader>
            <div className="flex items-center gap-3">
              <span className="text-2xl">🇺🇸</span>
              <CardTitle className="text-lg">United States</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="bg-red-50 p-3 rounded-lg">
                <p className="text-sm font-semibold text-red-800">At-Will & Gig Work</p>
                <p className="text-xs text-red-700">No formal casual category</p>
              </div>
              <ul className="text-sm text-secondary-700 space-y-2">
                <li>• Employment generally at-will</li>
                <li>• Part-time, temporary, gig work available</li>
                <li>• No casual loading mandate</li>
                <li>• Benefits depend on employer</li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* Philippines */}
        <Card className="border-l-4 border-l-purple-500">
          <CardHeader>
            <div className="flex items-center gap-3">
              <span className="text-2xl">🇵🇭</span>
              <CardTitle className="text-lg">Philippines</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="bg-purple-50 p-3 rounded-lg">
                <p className="text-sm font-semibold text-purple-800">Casual Employment</p>
                <p className="text-xs text-purple-700">Different legal definition</p>
              </div>
              <ul className="text-sm text-secondary-700 space-y-2">
                <li>• Work not usually necessary to business</li>
                <li>• Limited to 1 year maximum</li>
                <li>• Becomes regular if role is continuous</li>
                <li>• Daily-rate arrangements common</li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* Japan */}
        <Card className="border-l-4 border-l-pink-500">
          <CardHeader>
            <div className="flex items-center gap-3">
              <span className="text-2xl">🇯🇵</span>
              <CardTitle className="text-lg">Japan</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="bg-pink-50 p-3 rounded-lg">
                <p className="text-sm font-semibold text-pink-800">Part-time (Arubaito)</p>
                <p className="text-xs text-pink-700">No casual like Australia</p>
              </div>
              <ul className="text-sm text-secondary-700 space-y-2">
                <li>• Uses part-time or fixed-term contracts</li>
                <li>• Some protections if hour thresholds met</li>
                <li>• Lifetime employment traditions influence</li>
                <li>• Non-regular work has grown</li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* Canada */}
        <Card className="border-l-4 border-l-indigo-500">
          <CardHeader>
            <div className="flex items-center gap-3">
              <span className="text-2xl">🇨🇦</span>
              <CardTitle className="text-lg">Canada</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="bg-indigo-50 p-3 rounded-lg">
                <p className="text-sm font-semibold text-indigo-800">On-Call & Seasonal</p>
                <p className="text-xs text-indigo-700">No specific casual category</p>
              </div>
              <ul className="text-sm text-secondary-700 space-y-2">
                <li>• Part-time, temporary, seasonal options</li>
                <li>• Entitled to minimum employment standards</li>
                <li>• Vacation pay and public holidays</li>
                <li>• Provincial regulations vary</li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* Singapore */}
        <Card className="border-l-4 border-l-teal-500">
          <CardHeader>
            <div className="flex items-center gap-3">
              <span className="text-2xl">🇸🇬</span>
              <CardTitle className="text-lg">Singapore</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="bg-teal-50 p-3 rounded-lg">
                <p className="text-sm font-semibold text-teal-800">Part-time & Temporary</p>
                <p className="text-xs text-teal-700">No distinct casual category</p>
              </div>
              <ul className="text-sm text-secondary-700 space-y-2">
                <li>• Part-time less than 35 hours/week</li>
                <li>• Casual/daily workers limited rights</li>
                <li>• Benefits accrue if employed ≥3 months</li>
                <li>• Temporary contracts available</li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* Ireland */}
        <Card className="border-l-4 border-l-emerald-500">
          <CardHeader>
            <div className="flex items-center gap-3">
              <span className="text-2xl">🇮🇪</span>
              <CardTitle className="text-lg">Ireland</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="bg-emerald-50 p-3 rounded-lg">
                <p className="text-sm font-semibold text-emerald-800">Casual Part-time</p>
                <p className="text-xs text-emerald-700">Restricted zero-hours</p>
              </div>
              <ul className="text-sm text-secondary-700 space-y-2">
                <li>• "Banded hours contract" after 12 months</li>
                <li>• Zero-hours contracts restricted</li>
                <li>• Less flexible than Australia/NZ</li>
                <li>• Worker protection reforms</li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Key Takeaways */}
      <Card className="bg-gradient-to-br from-primary-50 to-accent-50 border-primary-200">
        <CardHeader>
          <CardTitle className="text-xl text-center">🔑 Key Takeaways for Global Workforce Planning</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="text-center">
              <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <span className="text-green-600 font-bold">🇦🇺🇳🇿</span>
              </div>
              <h4 className="font-semibold text-secondary-900 mb-2">Closest to Australia</h4>
              <p className="text-sm text-secondary-600">
                New Zealand, UK, Philippines offer similar flexible arrangements 
                though with different legal frameworks
              </p>
            </div>
            <div className="text-center">
              <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <span className="text-blue-600 font-bold">🇺🇸🇬🇧</span>
              </div>
              <h4 className="font-semibold text-secondary-900 mb-2">Similar Flexibility</h4>
              <p className="text-sm text-secondary-600">
                UK (zero-hours), US (gig/at-will), Canada, Hong Kong, 
                Singapore offer flexibility but no casual loading
              </p>
            </div>
            <div className="text-center">
              <div className="w-12 h-12 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <span className="text-purple-600 font-bold">🏆</span>
              </div>
              <h4 className="font-semibold text-secondary-900 mb-2">Australia is Unique</h4>
              <p className="text-sm text-secondary-600">
                Only Australia has a strong legislated "casual" category 
                with mandated casual loading compensation
              </p>
            </div>
          </div>
      
          <div className="mt-8 p-4 bg-white rounded-lg border border-primary-200">
            <p className="text-sm text-secondary-700 text-center">
              <strong>Important:</strong> This information is for general guidance only. 
              Employment laws change frequently and vary by jurisdiction. Always consult 
              with local employment law experts for specific situations and current regulations.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
