import { Globe, Mail, Phone, Eye, Edit, Trash2, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import type { CountryManagementState } from "@/features/countries/hooks/useCountryManagement";

export function CountriesTable({ page }: { page: CountryManagementState }) {
  const {
    filteredCountries, openViewDialog, openEditDialog, handleDeleteCountry,
    handleActivateCountry, searchTerm, statusFilter,
  } = page;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Globe className="h-5 w-5" />
          Countries ({filteredCountries.length})
        </CardTitle>
        <CardDescription>
          Manage all countries and their SDP entity information
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Country</TableHead>
                <TableHead>Company</TableHead>
                <TableHead>Currency</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredCountries.map((country: any) => (
                <TableRow key={country.id} data-testid={`row-country-${country.id}`}>
                  <TableCell>
                    <div>
                      <div className="font-medium" data-testid={`text-country-name-${country.id}`}>
                        {country.name}
                      </div>
                      <div className="text-sm text-gray-500">
                        {country.code} • {country.id}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div>
                      <div className="font-medium">{country.companyName}</div>
                      <div className="text-sm text-gray-500">
                        {country.legalEntityType?.replace('_', ' ').replace(/\b\w/g, (l: string) => l.toUpperCase())}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{country.currency}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge 
                      variant={country.isActive ? "default" : "secondary"}
                      data-testid={`badge-status-${country.id}`}
                    >
                      {country.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1">
                      {country.email && (
                        <div className="flex items-center gap-1 text-sm">
                          <Mail className="h-3 w-3" />
                          {country.email}
                        </div>
                      )}
                      {country.phoneNumber && (
                        <div className="flex items-center gap-1 text-sm">
                          <Phone className="h-3 w-3" />
                          {country.phoneNumber}
                        </div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openViewDialog(country)}
                        data-testid={`button-view-${country.id}`}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditDialog(country)}
                        data-testid={`button-edit-${country.id}`}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      {country.isActive ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteCountry(country.id)}
                          data-testid={`button-deactivate-${country.id}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleActivateCountry(country.id)}
                          data-testid={`button-activate-${country.id}`}
                        >
                          <RotateCcw className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
      
          {filteredCountries.length === 0 && (
            <div className="text-center py-8">
              <Globe className="mx-auto h-12 w-12 text-gray-400" />
              <h3 className="mt-2 text-sm font-medium text-gray-900">No countries found</h3>
              <p className="mt-1 text-sm text-gray-500">
                {searchTerm || statusFilter !== "all" 
                  ? "Try adjusting your search or filters" 
                  : "Get started by adding your first country"
                }
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
