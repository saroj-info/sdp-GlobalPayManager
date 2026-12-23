import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { FileText, Upload } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

export const DocumentFormView = ({ countryId, onSuccess, onCancel }: { 
  countryId: string; 
  onSuccess: () => void; 
  onCancel: () => void; 
}) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [uploadedFile, setUploadedFile] = useState<any>(null);
  const [isUploading, setIsUploading] = useState(false);
  
  const documentSchema = z.object({
    name: z.string().min(1, "Document name is required"),
    category: z.string().min(1, "Category is required"),
    description: z.string().optional()
  });

  const form = useForm({
    resolver: zodResolver(documentSchema),
    defaultValues: { name: "", category: "", description: "" }
  });

  const addDocumentMutation = useMutation({
    mutationFn: async (data: any) => {
      if (!uploadedFile) {
        throw new Error("Please upload a file before submitting");
      }

      const response = await apiRequest('POST', `/api/admin/countries/${countryId}/documents`, {
        name: data.name,
        category: data.category,
        description: data.description,
        objectKey: uploadedFile.objectKey,
        size: uploadedFile.size,
        contentType: uploadedFile.contentType
      });
      return response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/countries', countryId, 'documents'] });
      toast({
        title: "Success",
        description: "Document uploaded successfully",
      });
      onSuccess();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add document",
        variant: "destructive",
      });
    }
  });

  const handleFileUpload = async (file: File) => {
    setIsUploading(true);
    try {
      // Get category for the upload URL
      const category = form.getValues("category") || "other";
      
      // Get upload URL from backend
      const response = await apiRequest('GET', `/api/countries/${countryId}/documents/upload-url?documentType=${encodeURIComponent(category)}`);
      const { uploadURL: url } = await response.json();
      
      // Upload file directly to object storage
      const uploadResponse = await fetch(url, {
        method: 'PUT',
        body: file,
        headers: {
          'Content-Type': file.type,
        },
      });

      if (!uploadResponse.ok) {
        throw new Error('File upload failed');
      }

      setUploadedFile({
        name: file.name,
        size: file.size,
        contentType: file.type,
        objectKey: url // the server turns the signed URL into the stored path
      });

      // Auto-fill document name if not set
      if (!form.getValues("name")) {
        form.setValue("name", file.name);
      }

      toast({
        title: "Success",
        description: "File uploaded successfully",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to upload file",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((data) => addDocumentMutation.mutate(data))} className="space-y-4">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Document Name *</FormLabel>
              <FormControl>
                <Input placeholder="Certificate of Incorporation" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="category"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Category *</FormLabel>
              <FormControl>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="incorporation">Incorporation</SelectItem>
                    <SelectItem value="tax">Tax Documents</SelectItem>
                    <SelectItem value="insurance">Insurance</SelectItem>
                    <SelectItem value="compliance">Compliance</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* File Upload Section */}
        <div>
          <Label>Document File *</Label>
          <div className="mt-2 border-2 border-dashed border-gray-300 rounded-lg p-4">
            {uploadedFile ? (
              <div className="flex items-center gap-3">
                <FileText className="h-8 w-8 text-green-600" />
                <div>
                  <div className="font-medium text-sm">{uploadedFile.name}</div>
                  <div className="text-xs text-gray-600">
                    {(uploadedFile.size / 1024 / 1024).toFixed(2)} MB
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setUploadedFile(null)}
                >
                  Remove
                </Button>
              </div>
            ) : (
              <div className="text-center">
                <input
                  type="file"
                  id="file-upload"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFileUpload(file);
                  }}
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.txt"
                />
                <label htmlFor="file-upload" className="cursor-pointer">
                  <div className="flex flex-col items-center">
                    <Upload className="h-8 w-8 text-gray-400 mb-2" />
                    <div className="text-sm text-gray-600">
                      {isUploading ? "Uploading..." : "Click to upload document"}
                    </div>
                    <div className="text-xs text-gray-400 mt-1">
                      PDF, DOC, DOCX, JPG, PNG, TXT (max 10MB)
                    </div>
                  </div>
                </label>
              </div>
            )}
          </div>
        </div>

        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Description</FormLabel>
              <FormControl>
                <Textarea placeholder="Document description" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex justify-end space-x-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button 
            type="submit" 
            disabled={addDocumentMutation.isPending || isUploading || !uploadedFile}
          >
            {addDocumentMutation.isPending ? "Adding..." : "Add Document"}
          </Button>
        </div>
      </form>
    </Form>
  );
};
