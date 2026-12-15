import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AttendanceRecord, Student, UnregisteredReport } from '../types';

interface AbsensiDB extends DBSchema {
  students: {
    key: string;
    value: Student;
  };
  attendance_queue: {
    key: string;
    value: AttendanceRecord;
  };
  report_queue: {
    key: string;
    value: UnregisteredReport;
  };
}

let dbPromise: Promise<IDBPDatabase<AbsensiDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<AbsensiDB>('absensi-aida-db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('students')) {
          db.createObjectStore('students', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('attendance_queue')) {
          db.createObjectStore('attendance_queue', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('report_queue')) {
          db.createObjectStore('report_queue', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function cacheStudentsToIdb(students: Student[]): Promise<void> {
  try {
    const db = await getDb();
    const tx = db.transaction('students', 'readwrite');
    await tx.store.clear();
    for (const st of students) {
      await tx.store.put(st);
    }
    await tx.done;
  } catch {
    // Ignore IDB errors in restricted contexts
  }
}

export async function loadCachedStudentsFromIdb(): Promise<Student[]> {
  try {
    const db = await getDb();
    return await db.getAll('students');
  } catch {
    return [];
  }
}

export async function enqueueAttendance(record: AttendanceRecord): Promise<void> {
  try {
    const db = await getDb();
    await db.put('attendance_queue', record);
  } catch {
    // Ignore IDB errors
  }
}

export async function getQueuedAttendance(): Promise<AttendanceRecord[]> {
  try {
    const db = await getDb();
    return await db.getAll('attendance_queue');
  } catch {
    return [];
  }
}

export async function clearQueuedAttendance(ids: string[]): Promise<void> {
  try {
    const db = await getDb();
    const tx = db.transaction('attendance_queue', 'readwrite');
    for (const id of ids) {
      await tx.store.delete(id);
    }
    await tx.done;
  } catch {
    // Ignore IDB errors
  }
}

export async function enqueueReport(report: UnregisteredReport): Promise<void> {
  try {
    const db = await getDb();
    await db.put('report_queue', report);
  } catch {
    // Ignore IDB errors
  }
}

export async function getQueuedReports(): Promise<UnregisteredReport[]> {
  try {
    const db = await getDb();
    return await db.getAll('report_queue');
  } catch {
    return [];
  }
}

export async function clearQueuedReports(ids: string[]): Promise<void> {
  try {
    const db = await getDb();
    const tx = db.transaction('report_queue', 'readwrite');
    for (const id of ids) {
      await tx.store.delete(id);
    }
    await tx.done;
  } catch {
    // Ignore IDB errors
  }
}
