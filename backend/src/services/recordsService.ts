// ===========================================
// Medical Records Service
// ===========================================

import { getFirestore, getStorage, COLLECTIONS } from '../config/firebase';
import { MedicalRecord, RecordProcessingStatus } from '../types';
import { errors } from '../utils/errors';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config/env';
import { logger } from '../utils/logger';

const db = () => getFirestore();
const storage = () => getStorage();

interface UploadRecordData {
  type: MedicalRecord['type'];
  title: string;
  description?: string;
  recordDate: string;
  doctorName?: string;
  hospitalName?: string;
  tags?: string[];
}

// ===========================================
// File Upload & Storage
// ===========================================

/**
 * Generate a secure signed URL for file access
 */
const generateSignedUrl = async (filePath: string, expirationDays = 7): Promise<string> => {
  const bucket = storage().bucket(config.firebaseStorageBucket);
  const file = bucket.file(filePath);
  
  const [signedUrl] = await file.getSignedUrl({
    action: 'read',
    expires: Date.now() + expirationDays * 24 * 60 * 60 * 1000,
  });
  
  return signedUrl;
};

/**
 * Upload a medical record file to Cloud Storage
 */
export const uploadRecord = async (
  userId: string,
  file: Express.Multer.File,
  data: UploadRecordData
): Promise<MedicalRecord> => {
  const recordId = uuidv4();
  const now = new Date();

  // Generate unique file path with proper extension
  const fileExtension = file.originalname.split('.').pop()?.toLowerCase() || 'bin';
  const sanitizedFileName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
  const filePath = `records/${userId}/${recordId}/${sanitizedFileName}`;

  logger.info(`Uploading medical record: ${filePath}`);

  // Upload to Cloud Storage
  const bucket = storage().bucket(config.firebaseStorageBucket);
  const fileRef = bucket.file(filePath);

  await fileRef.save(file.buffer, {
    metadata: {
      contentType: file.mimetype,
      cacheControl: 'private, max-age=31536000',
      metadata: {
        userId,
        recordId,
        originalName: file.originalname,
        uploadedAt: now.toISOString(),
      },
    },
  });

  // Generate signed URL for secure access
  const signedUrl = await generateSignedUrl(filePath);

  // Create record document
  const record: MedicalRecord = {
    id: recordId,
    userId,
    type: data.type,
    title: data.title,
    description: data.description,
    
    // File info
    fileURL: signedUrl,
    filePath: filePath,
    fileType: file.mimetype,
    fileSize: file.size,
    originalFileName: file.originalname,
    
    // Processing status - starts as pending
    status: 'pending',
    
    // Metadata
    recordDate: data.recordDate,
    uploadedAt: now,
    doctorName: data.doctorName,
    hospitalName: data.hospitalName,
    tags: data.tags || [],
    
    createdAt: now,
    updatedAt: now,
  };

  await db().collection(COLLECTIONS.MEDICAL_RECORDS).doc(recordId).set(record);

  logger.info(`Medical record created: ${recordId} for user: ${userId}`);

  return record;
};

/**
 * Refresh the signed URL for a record
 */
export const refreshRecordUrl = async (
  userId: string,
  recordId: string
): Promise<string> => {
  const record = await getRecordById(userId, recordId);
  
  const newUrl = await generateSignedUrl(record.filePath);
  
  await db().collection(COLLECTIONS.MEDICAL_RECORDS).doc(recordId).update({
    fileURL: newUrl,
    updatedAt: new Date(),
  });
  
  return newUrl;
};

// ===========================================
// Status Management
// ===========================================

/**
 * Update record processing status
 */
export const updateRecordStatus = async (
  recordId: string,
  status: RecordProcessingStatus,
  error?: string
): Promise<MedicalRecord> => {
  const recordRef = db().collection(COLLECTIONS.MEDICAL_RECORDS).doc(recordId);
  const doc = await recordRef.get();

  if (!doc.exists) {
    throw errors.notFound('Medical record');
  }

  const updateData: Partial<MedicalRecord> = {
    status,
    updatedAt: new Date(),
  };

  if (status === 'analyzed') {
    updateData.analyzedAt = new Date();
  }

  if (status === 'failed' && error) {
    updateData.processingError = error;
  }

  await recordRef.update(updateData);

  const updated = await recordRef.get();
  return { id: updated.id, ...updated.data() } as MedicalRecord;
};

/**
 * Save AI analysis results
 */
export const saveAnalysisResults = async (
  recordId: string,
  analysis: {
    summary: string;
    extractedData?: MedicalRecord['extractedData'];
  }
): Promise<MedicalRecord> => {
  const recordRef = db().collection(COLLECTIONS.MEDICAL_RECORDS).doc(recordId);
  const doc = await recordRef.get();

  if (!doc.exists) {
    throw errors.notFound('Medical record');
  }

  await recordRef.update({
    status: 'analyzed',
    aiSummary: analysis.summary,
    extractedData: analysis.extractedData || null,
    analyzedAt: new Date(),
    updatedAt: new Date(),
  });

  const updated = await recordRef.get();
  return { id: updated.id, ...updated.data() } as MedicalRecord;
};

/**
 * Get records pending analysis
 */
export const getPendingRecords = async (limit = 10): Promise<MedicalRecord[]> => {
  const snapshot = await db()
    .collection(COLLECTIONS.MEDICAL_RECORDS)
    .where('status', '==', 'pending')
    .orderBy('createdAt', 'asc')
    .limit(limit)
    .get();

  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  })) as MedicalRecord[];
};

// ===========================================
// CRUD Operations
// ===========================================

/**
 * Get all records for a user
 */
export const getUserRecords = async (
  userId: string,
  type?: MedicalRecord['type'],
  status?: RecordProcessingStatus
): Promise<MedicalRecord[]> => {
  let query = db()
    .collection(COLLECTIONS.MEDICAL_RECORDS)
    .where('userId', '==', userId) as FirebaseFirestore.Query;

  if (type) {
    query = query.where('type', '==', type);
  }

  if (status) {
    query = query.where('status', '==', status);
  }

  const snapshot = await query.orderBy('recordDate', 'desc').get();

  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  })) as MedicalRecord[];
};

/**
 * Get record by ID
 */
export const getRecordById = async (
  userId: string,
  recordId: string
): Promise<MedicalRecord> => {
  const doc = await db().collection(COLLECTIONS.MEDICAL_RECORDS).doc(recordId).get();

  if (!doc.exists) {
    throw errors.notFound('Medical record');
  }

  const record = { id: doc.id, ...doc.data() } as MedicalRecord;

  if (record.userId !== userId) {
    throw errors.forbidden('You do not have access to this record');
  }

  return record;
};

/**
 * Update record metadata
 */
export const updateRecord = async (
  userId: string,
  recordId: string,
  updates: Partial<UploadRecordData>
): Promise<MedicalRecord> => {
  const recordRef = db().collection(COLLECTIONS.MEDICAL_RECORDS).doc(recordId);
  const doc = await recordRef.get();

  if (!doc.exists) {
    throw errors.notFound('Medical record');
  }

  const record = doc.data() as MedicalRecord;

  if (record.userId !== userId) {
    throw errors.forbidden('You do not have access to this record');
  }

  const updateData = {
    ...updates,
    updatedAt: new Date(),
  };

  await recordRef.update(updateData);

  const updated = await recordRef.get();
  return { id: updated.id, ...updated.data() } as MedicalRecord;
};

/**
 * Delete a record
 */
export const deleteRecord = async (
  userId: string,
  recordId: string
): Promise<void> => {
  const record = await getRecordById(userId, recordId);

  // Delete from Cloud Storage
  try {
    const bucket = storage().bucket(config.firebaseStorageBucket);
    await bucket.file(record.filePath).delete();
    logger.info(`Deleted file from storage: ${record.filePath}`);
  } catch (error) {
    logger.warn(`Failed to delete file from storage: ${record.filePath}`, error);
    // Continue with Firestore deletion even if storage delete fails
  }

  // Delete from Firestore
  await db().collection(COLLECTIONS.MEDICAL_RECORDS).doc(recordId).delete();
  logger.info(`Deleted medical record: ${recordId}`);
};

// ===========================================
// Search & Analytics
// ===========================================

/**
 * Search records by keyword
 */
export const searchRecords = async (
  userId: string,
  keyword: string
): Promise<MedicalRecord[]> => {
  // Get all user records first (Firestore doesn't support full-text search)
  const records = await getUserRecords(userId);

  const keywordLower = keyword.toLowerCase();

  return records.filter(
    (record) =>
      record.title.toLowerCase().includes(keywordLower) ||
      record.description?.toLowerCase().includes(keywordLower) ||
      record.doctorName?.toLowerCase().includes(keywordLower) ||
      record.hospitalName?.toLowerCase().includes(keywordLower) ||
      record.aiSummary?.toLowerCase().includes(keywordLower) ||
      record.tags.some((tag) => tag.toLowerCase().includes(keywordLower))
  );
};

/**
 * Get records count by type
 */
export const getRecordsCountByType = async (
  userId: string
): Promise<Record<MedicalRecord['type'], number>> => {
  const records = await getUserRecords(userId);

  const counts: Record<string, number> = {
    prescription: 0,
    'lab-report': 0,
    scan: 0,
    'discharge-summary': 0,
    other: 0,
  };

  records.forEach((record) => {
    counts[record.type] = (counts[record.type] || 0) + 1;
  });

  return counts as Record<MedicalRecord['type'], number>;
};

/**
 * Get records statistics for a user
 */
export const getRecordsStats = async (
  userId: string
): Promise<{
  total: number;
  byType: Record<string, number>;
  byStatus: Record<string, number>;
  totalSize: number;
}> => {
  const records = await getUserRecords(userId);

  const byType: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  let totalSize = 0;

  records.forEach((record) => {
    byType[record.type] = (byType[record.type] || 0) + 1;
    byStatus[record.status] = (byStatus[record.status] || 0) + 1;
    totalSize += record.fileSize;
  });

  return {
    total: records.length,
    byType,
    byStatus,
    totalSize,
  };
};

/**
 * Get download URL for a record (refreshes if expired)
 */
export const getDownloadUrl = async (
  userId: string,
  recordId: string
): Promise<string> => {
  const record = await getRecordById(userId, recordId);
  
  // Generate a fresh signed URL
  return generateSignedUrl(record.filePath, 1); // 1 day expiry for downloads
};
