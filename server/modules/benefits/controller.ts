/** Benefits package (sample data). */
import type { Response } from "express";
import { storage } from "../../storage";

// Benefits package route for workers
export async function getBenefitsPackage(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;
    
    if (userType !== 'worker') {
      return res.status(403).json({ message: "Access denied. Workers only." });
    }
    
    const worker = await storage.getWorkerByUserId(userId);
    if (!worker) {
      return res.status(404).json({ message: "Worker profile not found" });
    }
    
    // Mock benefits package for now - in real implementation, this would come from the business
    const mockBenefitsPackage = {
      id: 'benefits-123',
      businessId: worker.businessId,
      workerId: worker.id,
      packageName: 'Standard Employee Package',
      benefits: [
        {
          name: 'Health Insurance',
          description: 'Comprehensive medical coverage including dental and vision',
          value: '100% premium covered',
          category: 'health'
        },
        {
          name: 'Flexible Work Arrangement',
          description: 'Hybrid work-from-home policy with flexible hours',
          value: '3 days remote per week',
          category: 'flexibility'
        },
        {
          name: 'Professional Development',
          description: 'Annual budget for courses, conferences, and training',
          value: '$2,000 AUD annually',
          category: 'development'
        },
        {
          name: 'Wellness Program',
          description: 'Gym membership and mental health support',
          value: 'Fully covered',
          category: 'wellness'
        }
      ],
      createdAt: new Date(),
      updatedAt: new Date()
    };
    
    res.json(mockBenefitsPackage);
  } catch (error: any) {
    console.error("Error fetching benefits package:", error);
    res.status(500).json({ message: "Failed to fetch benefits package" });
  }
}
