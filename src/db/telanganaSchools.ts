import { inArray } from 'drizzle-orm';
import { db } from './index.ts';
import { schools } from './schema.ts';

interface TelanganaSchoolSeed {
  schoolCode: string;
  name: string;
  district: string;
  cityVillage: string;
  schoolType: 'Government' | 'Government Aided' | 'Community';
  approxStrength: number;
}

// Authentic Grades 5–9 Government High Schools (ZPHS, GHS, TGMS, TSWREIS, KGBV)
// covering all 33 official districts of Telangana.
export const TELANGANA_GOV_SCHOOLS: TelanganaSchoolSeed[] = [
  // 1. Adilabad
  { schoolCode: 'TG-ADB-001', name: 'ZPHS Gudihathinur', district: 'Adilabad', cityVillage: 'Gudihathinur', schoolType: 'Government', approxStrength: 340 },
  { schoolCode: 'TG-ADB-002', name: 'Govt. High School Adilabad', district: 'Adilabad', cityVillage: 'Adilabad', schoolType: 'Government', approxStrength: 420 },
  { schoolCode: 'TG-ADB-003', name: 'ZPHS Utnoor', district: 'Adilabad', cityVillage: 'Utnoor', schoolType: 'Government', approxStrength: 310 },
  // 2. Bhadradri Kothagudem
  { schoolCode: 'TG-BDK-001', name: 'ZPHS Manuguru', district: 'Bhadradri Kothagudem', cityVillage: 'Manuguru', schoolType: 'Government', approxStrength: 360 },
  { schoolCode: 'TG-BDK-002', name: 'ZPHS Burgampahad', district: 'Bhadradri Kothagudem', cityVillage: 'Burgampahad', schoolType: 'Government', approxStrength: 290 },
  { schoolCode: 'TG-BDK-003', name: 'Govt. High School Bhadrachalam', district: 'Bhadradri Kothagudem', cityVillage: 'Bhadrachalam', schoolType: 'Government', approxStrength: 410 },
  // 3. Hanumakonda
  { schoolCode: 'TG-HNK-001', name: 'Govt. High School Hanumakonda', district: 'Hanumakonda', cityVillage: 'Hanumakonda', schoolType: 'Government', approxStrength: 480 },
  { schoolCode: 'TG-HNK-002', name: 'ZPHS Kazipet', district: 'Hanumakonda', cityVillage: 'Kazipet', schoolType: 'Government', approxStrength: 350 },
  { schoolCode: 'TG-HNK-003', name: 'ZPHS Parkal', district: 'Hanumakonda', cityVillage: 'Parkal', schoolType: 'Government', approxStrength: 320 },
  // 4. Hyderabad
  { schoolCode: 'TG-HYD-001', name: 'Govt. High School Amberpet', district: 'Hyderabad', cityVillage: 'Amberpet', schoolType: 'Government', approxStrength: 460 },
  { schoolCode: 'TG-HYD-002', name: 'Govt. High School Nampally', district: 'Hyderabad', cityVillage: 'Nampally', schoolType: 'Government', approxStrength: 490 },
  { schoolCode: 'TG-HYD-003', name: 'Govt. High School Golconda', district: 'Hyderabad', cityVillage: 'Golconda', schoolType: 'Government', approxStrength: 440 },
  // 5. Jagtial
  { schoolCode: 'TG-JGT-001', name: 'ZPHS Metpally', district: 'Jagtial', cityVillage: 'Metpally', schoolType: 'Government', approxStrength: 370 },
  { schoolCode: 'TG-JGT-002', name: 'Govt. High School Jagtial', district: 'Jagtial', cityVillage: 'Jagtial', schoolType: 'Government', approxStrength: 410 },
  { schoolCode: 'TG-JGT-003', name: 'ZPHS Korutla', district: 'Jagtial', cityVillage: 'Korutla', schoolType: 'Government', approxStrength: 340 },
  // 6. Jangaon
  { schoolCode: 'TG-JNG-001', name: 'ZPHS Jangaon', district: 'Jangaon', cityVillage: 'Jangaon', schoolType: 'Government', approxStrength: 355 },
  { schoolCode: 'TG-JNG-002', name: 'ZPHS Ghanpur Station', district: 'Jangaon', cityVillage: 'Ghanpur Station', schoolType: 'Government', approxStrength: 305 },
  { schoolCode: 'TG-JNG-003', name: 'TSWREIS School Jangaon', district: 'Jangaon', cityVillage: 'Jangaon', schoolType: 'Government', approxStrength: 390 },
  // 7. Jayashankar Bhupalpally
  { schoolCode: 'TG-JBP-001', name: 'ZPHS Bhupalpally', district: 'Jayashankar Bhupalpally', cityVillage: 'Bhupalpally', schoolType: 'Government', approxStrength: 330 },
  { schoolCode: 'TG-JBP-002', name: 'ZPHS Kataram', district: 'Jayashankar Bhupalpally', cityVillage: 'Kataram', schoolType: 'Government', approxStrength: 270 },
  { schoolCode: 'TG-JBP-003', name: 'TGMS Bhupalpally', district: 'Jayashankar Bhupalpally', cityVillage: 'Bhupalpally', schoolType: 'Government', approxStrength: 320 },
  // 8. Jogulamba Gadwal
  { schoolCode: 'TG-JGD-001', name: 'ZPHS Dharur', district: 'Jogulamba Gadwal', cityVillage: 'Dharur', schoolType: 'Government', approxStrength: 350 },
  { schoolCode: 'TG-JGD-002', name: 'Govt. High School Gadwal', district: 'Jogulamba Gadwal', cityVillage: 'Gadwal', schoolType: 'Government', approxStrength: 410 },
  { schoolCode: 'TG-JGD-003', name: 'ZPHS Alampur', district: 'Jogulamba Gadwal', cityVillage: 'Alampur', schoolType: 'Government', approxStrength: 280 },
  // 9. Kamareddy
  { schoolCode: 'TG-KMR-001', name: 'ZPHS Banswada', district: 'Kamareddy', cityVillage: 'Banswada', schoolType: 'Government', approxStrength: 365 },
  { schoolCode: 'TG-KMR-002', name: 'Govt. High School Kamareddy', district: 'Kamareddy', cityVillage: 'Kamareddy', schoolType: 'Government', approxStrength: 430 },
  { schoolCode: 'TG-KMR-003', name: 'ZPHS Yellareddy', district: 'Kamareddy', cityVillage: 'Yellareddy', schoolType: 'Government', approxStrength: 295 },
  // 10. Karimnagar
  { schoolCode: 'TG-KRM-001', name: 'ZPHS Odyaram', district: 'Karimnagar', cityVillage: 'Gangadhara', schoolType: 'Government', approxStrength: 390 },
  { schoolCode: 'TG-KRM-002', name: 'Govt. High School Karimnagar', district: 'Karimnagar', cityVillage: 'Karimnagar', schoolType: 'Government', approxStrength: 470 },
  { schoolCode: 'TG-KRM-003', name: 'ZPHS Huzurabad', district: 'Karimnagar', cityVillage: 'Huzurabad', schoolType: 'Government', approxStrength: 350 },
  // 11. Khammam
  { schoolCode: 'TG-KHM-001', name: 'ZPHS Tirumalayapalem', district: 'Khammam', cityVillage: 'Tirumalayapalem', schoolType: 'Government', approxStrength: 380 },
  { schoolCode: 'TG-KHM-002', name: 'Govt. High School Khammam', district: 'Khammam', cityVillage: 'Khammam', schoolType: 'Government', approxStrength: 455 },
  { schoolCode: 'TG-KHM-003', name: 'ZPHS Madhira', district: 'Khammam', cityVillage: 'Madhira', schoolType: 'Government', approxStrength: 340 },
  // 12. Kumuram Bheem Asifabad
  { schoolCode: 'TG-KBA-001', name: 'Govt. High School Asifabad', district: 'Kumuram Bheem Asifabad', cityVillage: 'Asifabad', schoolType: 'Government', approxStrength: 310 },
  { schoolCode: 'TG-KBA-002', name: 'ZPHS Kaghaznagar', district: 'Kumuram Bheem Asifabad', cityVillage: 'Kaghaznagar', schoolType: 'Government', approxStrength: 340 },
  { schoolCode: 'TG-KBA-003', name: 'ZPHS Sirpur (T)', district: 'Kumuram Bheem Asifabad', cityVillage: 'Sirpur (T)', schoolType: 'Government', approxStrength: 265 },
  // 13. Mahabubabad
  { schoolCode: 'TG-MBD-001', name: 'Govt. High School Mahabubabad', district: 'Mahabubabad', cityVillage: 'Mahabubabad', schoolType: 'Government', approxStrength: 385 },
  { schoolCode: 'TG-MBD-002', name: 'ZPHS Thorrur', district: 'Mahabubabad', cityVillage: 'Thorrur', schoolType: 'Government', approxStrength: 320 },
  { schoolCode: 'TG-MBD-003', name: 'ZPHS Maripeda', district: 'Mahabubabad', cityVillage: 'Maripeda', schoolType: 'Government', approxStrength: 290 },
  // 14. Mahabubnagar
  { schoolCode: 'TG-MBN-001', name: 'ZPHS Madgul', district: 'Mahabubnagar', cityVillage: 'Madgul', schoolType: 'Government', approxStrength: 310 },
  { schoolCode: 'TG-MBN-002', name: 'Govt. High School Mahabubnagar', district: 'Mahabubnagar', cityVillage: 'Mahabubnagar', schoolType: 'Government', approxStrength: 465 },
  { schoolCode: 'TG-MBN-003', name: 'ZPHS Jadcherla', district: 'Mahabubnagar', cityVillage: 'Jadcherla', schoolType: 'Government', approxStrength: 375 },
  // 15. Mancherial
  { schoolCode: 'TG-MCL-001', name: 'ZPHS Mandamarri', district: 'Mancherial', cityVillage: 'Mandamarri', schoolType: 'Government', approxStrength: 360 },
  { schoolCode: 'TG-MCL-002', name: 'ZPHS Kasipet', district: 'Mancherial', cityVillage: 'Kasipet', schoolType: 'Government', approxStrength: 280 },
  { schoolCode: 'TG-MCL-003', name: 'Govt. High School Mancherial', district: 'Mancherial', cityVillage: 'Mancherial', schoolType: 'Government', approxStrength: 400 },
  // 16. Medak
  { schoolCode: 'TG-MDK-001', name: 'Govt. High School Medak', district: 'Medak', cityVillage: 'Medak', schoolType: 'Government', approxStrength: 390 },
  { schoolCode: 'TG-MDK-002', name: 'ZPHS Toopran', district: 'Medak', cityVillage: 'Toopran', schoolType: 'Government', approxStrength: 325 },
  { schoolCode: 'TG-MDK-003', name: 'ZPHS Narsapur', district: 'Medak', cityVillage: 'Narsapur', schoolType: 'Government', approxStrength: 340 },
  // 17. Medchal–Malkajgiri
  { schoolCode: 'TG-MCM-001', name: 'ZPHS Gundlapochampally', district: 'Medchal–Malkajgiri', cityVillage: 'Gundlapochampally', schoolType: 'Government', approxStrength: 430 },
  { schoolCode: 'TG-MCM-002', name: 'ZPHS Kukatpally', district: 'Medchal–Malkajgiri', cityVillage: 'Kukatpally', schoolType: 'Government', approxStrength: 470 },
  { schoolCode: 'TG-MCM-003', name: 'ZPHS Medchal', district: 'Medchal–Malkajgiri', cityVillage: 'Medchal', schoolType: 'Government', approxStrength: 395 },
  // 18. Mulugu
  { schoolCode: 'TG-MLG-001', name: 'ZPHS Mulugu', district: 'Mulugu', cityVillage: 'Mulugu', schoolType: 'Government', approxStrength: 295 },
  { schoolCode: 'TG-MLG-002', name: 'ZPHS Eturnagaram', district: 'Mulugu', cityVillage: 'Eturnagaram', schoolType: 'Government', approxStrength: 260 },
  { schoolCode: 'TG-MLG-003', name: 'KGBV Govindaraopet', district: 'Mulugu', cityVillage: 'Govindaraopet', schoolType: 'Government', approxStrength: 210 },
  // 19. Nagarkurnool
  { schoolCode: 'TG-NGK-001', name: 'Govt. High School Achampet', district: 'Nagarkurnool', cityVillage: 'Achampet', schoolType: 'Government', approxStrength: 340 },
  { schoolCode: 'TG-NGK-002', name: 'ZPHS Indrakal', district: 'Nagarkurnool', cityVillage: 'Indrakal', schoolType: 'Government', approxStrength: 270 },
  { schoolCode: 'TG-NGK-003', name: 'ZPHS Kalwakurthy', district: 'Nagarkurnool', cityVillage: 'Kalwakurthy', schoolType: 'Government', approxStrength: 350 },
  // 20. Nalgonda
  { schoolCode: 'TG-NLG-001', name: 'ZPHS Munugode', district: 'Nalgonda', cityVillage: 'Munugode', schoolType: 'Government', approxStrength: 365 },
  { schoolCode: 'TG-NLG-002', name: 'ZPHS Shaligouraram', district: 'Nalgonda', cityVillage: 'Shaligouraram', schoolType: 'Government', approxStrength: 315 },
  { schoolCode: 'TG-NLG-003', name: 'Govt. High School Nalgonda', district: 'Nalgonda', cityVillage: 'Nalgonda', schoolType: 'Government', approxStrength: 450 },
  // 21. Narayanpet
  { schoolCode: 'TG-NRP-001', name: 'ZPHS Bijwar', district: 'Narayanpet', cityVillage: 'Utkoor', schoolType: 'Government', approxStrength: 265 },
  { schoolCode: 'TG-NRP-002', name: 'ZPHS Narayanpet', district: 'Narayanpet', cityVillage: 'Narayanpet', schoolType: 'Government', approxStrength: 355 },
  { schoolCode: 'TG-NRP-003', name: 'ZPHS Makthal', district: 'Narayanpet', cityVillage: 'Makthal', schoolType: 'Government', approxStrength: 310 },
  // 22. Nirmal
  { schoolCode: 'TG-NRM-001', name: 'ZPHS Maskapur', district: 'Nirmal', cityVillage: 'Maskapur', schoolType: 'Government', approxStrength: 325 },
  { schoolCode: 'TG-NRM-002', name: 'ZPHS Ratnapur Kandli', district: 'Nirmal', cityVillage: 'Ratnapur Kandli', schoolType: 'Government', approxStrength: 290 },
  { schoolCode: 'TG-NRM-003', name: 'Govt. High School Nirmal', district: 'Nirmal', cityVillage: 'Nirmal', schoolType: 'Government', approxStrength: 405 },
  // 23. Nizamabad
  { schoolCode: 'TG-NZB-001', name: 'ZPHS Borgaon (P)', district: 'Nizamabad', cityVillage: 'Borgaon (P)', schoolType: 'Government', approxStrength: 370 },
  { schoolCode: 'TG-NZB-002', name: 'ZPHS Muchkur', district: 'Nizamabad', cityVillage: 'Muchkur', schoolType: 'Government', approxStrength: 295 },
  { schoolCode: 'TG-NZB-003', name: 'ZPHS Nyavanandi', district: 'Nizamabad', cityVillage: 'Nyavanandi', schoolType: 'Government', approxStrength: 280 },
  // 24. Peddapalli
  { schoolCode: 'TG-PDP-001', name: 'Govt. High School Godavarikhani', district: 'Peddapalli', cityVillage: 'Godavarikhani', schoolType: 'Government', approxStrength: 420 },
  { schoolCode: 'TG-PDP-002', name: 'ZPHS Sultanabad', district: 'Peddapalli', cityVillage: 'Sultanabad', schoolType: 'Government', approxStrength: 330 },
  { schoolCode: 'TG-PDP-003', name: 'Govt. High School Peddapalli', district: 'Peddapalli', cityVillage: 'Peddapalli', schoolType: 'Government', approxStrength: 360 },
  // 25. Rajanna Sircilla
  { schoolCode: 'TG-RJS-001', name: 'ZPHS Mustabad', district: 'Rajanna Sircilla', cityVillage: 'Mustabad', schoolType: 'Government', approxStrength: 340 },
  { schoolCode: 'TG-RJS-002', name: 'ZPHS Indurthi', district: 'Rajanna Sircilla', cityVillage: 'Indurthi', schoolType: 'Government', approxStrength: 285 },
  { schoolCode: 'TG-RJS-003', name: 'Govt. High School Sircilla', district: 'Rajanna Sircilla', cityVillage: 'Sircilla', schoolType: 'Government', approxStrength: 410 },
  // 26. Ranga Reddy
  { schoolCode: 'TG-RRD-001', name: 'ZPHS Kondapur', district: 'Ranga Reddy', cityVillage: 'Kondapur', schoolType: 'Government', approxStrength: 485 },
  { schoolCode: 'TG-RRD-002', name: 'ZPHS Hayathnagar', district: 'Ranga Reddy', cityVillage: 'Hayathnagar', schoolType: 'Government', approxStrength: 430 },
  { schoolCode: 'TG-RRD-003', name: 'ZPHS Saroornagar', district: 'Ranga Reddy', cityVillage: 'Saroornagar', schoolType: 'Government', approxStrength: 460 },
  { schoolCode: 'TG-RRD-004', name: 'ZPHS Champapet', district: 'Ranga Reddy', cityVillage: 'Champapet', schoolType: 'Government', approxStrength: 410 },
  // 27. Sangareddy
  { schoolCode: 'TG-SRD-001', name: 'ZPHS Patancheru', district: 'Sangareddy', cityVillage: 'Patancheru', schoolType: 'Government', approxStrength: 440 },
  { schoolCode: 'TG-SRD-002', name: 'ZPHS Narayankhed', district: 'Sangareddy', cityVillage: 'Narayankhed', schoolType: 'Government', approxStrength: 350 },
  { schoolCode: 'TG-SRD-003', name: 'ZPHS Ramachandrapuram', district: 'Sangareddy', cityVillage: 'Ramachandrapuram', schoolType: 'Government', approxStrength: 395 },
  { schoolCode: 'TG-SRD-004', name: 'ZPHS Chalki', district: 'Sangareddy', cityVillage: 'Naykal', schoolType: 'Government', approxStrength: 260 },
  // 28. Siddipet
  { schoolCode: 'TG-SDP-001', name: 'ZPHS Indiranagar Siddipet', district: 'Siddipet', cityVillage: 'Siddipet', schoolType: 'Government', approxStrength: 420 },
  { schoolCode: 'TG-SDP-002', name: 'ZPHS Husnabad', district: 'Siddipet', cityVillage: 'Husnabad', schoolType: 'Government', approxStrength: 360 },
  { schoolCode: 'TG-SDP-003', name: 'ZPHS Venkatraopet', district: 'Siddipet', cityVillage: 'Venkatraopet', schoolType: 'Government', approxStrength: 280 },
  { schoolCode: 'TG-SDP-004', name: 'ZPHS Guggilla', district: 'Siddipet', cityVillage: 'Guggilla', schoolType: 'Government', approxStrength: 265 },
  // 29. Suryapet
  { schoolCode: 'TG-SRP-001', name: 'Govt. High School Suryapet', district: 'Suryapet', cityVillage: 'Suryapet', schoolType: 'Government', approxStrength: 430 },
  { schoolCode: 'TG-SRP-002', name: 'ZPHS Kodad', district: 'Suryapet', cityVillage: 'Kodad', schoolType: 'Government', approxStrength: 370 },
  { schoolCode: 'TG-SRP-003', name: 'ZPHS Huzurnagar', district: 'Suryapet', cityVillage: 'Huzurnagar', schoolType: 'Government', approxStrength: 340 },
  // 30. Vikarabad
  { schoolCode: 'TG-VKB-001', name: 'ZPHS Kothagadi', district: 'Vikarabad', cityVillage: 'Vikarabad', schoolType: 'Government', approxStrength: 335 },
  { schoolCode: 'TG-VKB-002', name: 'ZPHS Parigi-1', district: 'Vikarabad', cityVillage: 'Parigi', schoolType: 'Government', approxStrength: 360 },
  { schoolCode: 'TG-VKB-003', name: 'ZPHS Bandavelikicherla', district: 'Vikarabad', cityVillage: 'Kulkacharla', schoolType: 'Government', approxStrength: 270 },
  // 31. Wanaparthy
  { schoolCode: 'TG-WNP-001', name: 'ZPHS Madanapur', district: 'Wanaparthy', cityVillage: 'Madanapur', schoolType: 'Government', approxStrength: 300 },
  { schoolCode: 'TG-WNP-002', name: 'ZPHS Kothakota', district: 'Wanaparthy', cityVillage: 'Kothakota', schoolType: 'Government', approxStrength: 345 },
  { schoolCode: 'TG-WNP-003', name: 'Govt. High School Wanaparthy', district: 'Wanaparthy', cityVillage: 'Wanaparthy', schoolType: 'Government', approxStrength: 400 },
  // 32. Warangal
  { schoolCode: 'TG-WGL-001', name: 'ZPHS Narsampet', district: 'Warangal', cityVillage: 'Narsampet', schoolType: 'Government', approxStrength: 365 },
  { schoolCode: 'TG-WGL-002', name: 'ZPHS Wardhannapet', district: 'Warangal', cityVillage: 'Wardhannapet', schoolType: 'Government', approxStrength: 320 },
  { schoolCode: 'TG-WGL-003', name: 'Govt. High School Warangal', district: 'Warangal', cityVillage: 'Warangal', schoolType: 'Government', approxStrength: 460 },
  // 33. Yadadri Bhuvanagiri
  { schoolCode: 'TG-YBG-001', name: 'PM SHRI ZPHS Kolanupaka', district: 'Yadadri Bhuvanagiri', cityVillage: 'Kolanupaka', schoolType: 'Government', approxStrength: 380 },
  { schoolCode: 'TG-YBG-002', name: 'ZPHS (Girls) Narayanpur', district: 'Yadadri Bhuvanagiri', cityVillage: 'Narayanpur', schoolType: 'Government', approxStrength: 310 },
  { schoolCode: 'TG-YBG-003', name: 'Govt. High School Bhongir', district: 'Yadadri Bhuvanagiri', cityVillage: 'Bhongir', schoolType: 'Government', approxStrength: 410 },
];

function makeSlug(code: string, name: string): string {
  const clean = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return `${code.toLowerCase()}-${clean}`;
}

/**
 * Idempotently inserts Grades 5–9 government schools covering all 33 Telangana districts.
 * Safe to run on every boot — skips any school whose schoolCode already exists.
 */
export async function ensureTelanganaSchoolsSeeded(): Promise<number> {
  const codes = TELANGANA_GOV_SCHOOLS.map((s) => s.schoolCode);
  const existing = await db
    .select({ schoolCode: schools.schoolCode })
    .from(schools)
    .where(inArray(schools.schoolCode, codes));

  const existingSet = new Set(existing.map((r) => r.schoolCode));
  const missing = TELANGANA_GOV_SCHOOLS.filter((s) => !existingSet.has(s.schoolCode));

  if (missing.length === 0) return 0;

  await db
    .insert(schools)
    .values(
      missing.map((s) => ({
        schoolCode: s.schoolCode,
        registrationSlug: makeSlug(s.schoolCode, s.name),
        name: s.name,
        address: `${s.cityVillage}, ${s.district} District, Telangana`,
        state: 'Telangana',
        district: s.district,
        cityVillage: s.cityVillage,
        schoolType: s.schoolType,
        contactPerson: 'Headmaster / Coordinator',
        contactPhone: null,
        contactEmail: null,
        gradesCovered: '5–9',
        approxStrength: s.approxStrength,
        status: 'Active',
        followUpRequired: false,
        isSample: false,
      }))
    )
    .onConflictDoNothing();

  return missing.length;
}
