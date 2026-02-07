// ===========================================
// Routes Index
// ===========================================

import { Router } from 'express';
import healthRoutes from './health';
import profileRoutes from './profile';
import doctorRoutes from './doctors';
import appointmentRoutes from './appointments';
import medicineRoutes from './medicines';
import recordRoutes from './records';
import chatRoutes from './chat';
import hospitalRoutes from './hospitals';
import ambulanceRoutes from './ambulances';

const router = Router();

// Mount routes
router.use('/health', healthRoutes);
router.use('/api/profile', profileRoutes);
router.use('/api/doctors', doctorRoutes);
router.use('/api/appointments', appointmentRoutes);
router.use('/api/medicines', medicineRoutes);
router.use('/api/records', recordRoutes);
router.use('/api/chat', chatRoutes);
router.use('/api/hospitals', hospitalRoutes);
router.use('/api/ambulances', ambulanceRoutes);

export default router;
