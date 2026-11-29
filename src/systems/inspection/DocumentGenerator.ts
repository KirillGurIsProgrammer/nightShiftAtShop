import type { DocumentSet, IdentityDocument } from '../../entities/Document';
import type { NPCRecord } from '../../entities/NPC';

export type ImpostorType =
  | 'fake-license'
  | 'borrowed-identity'
  | 'photo-mismatch'
  | 'fake-registration'
  | 'contradictory-documents';

export interface ImpostorProfile {
  isImpostor: true;
  type: ImpostorType;
  legendName: string;
  issues: string[];
}

function splitName(fullName: string): [string, string] {
  const parts = fullName.trim().split(/\s+/);
  return [parts[0] ?? 'Неизвестный', parts.slice(1).join(' ') || 'Посетитель'];
}

export class DocumentGenerator {
  generate(npc: NPCRecord, night: number, impostor?: ImpostorProfile): DocumentSet {
    const [firstName, lastName] = splitName(npc.name);
    const baseIssue = 2026 + Math.floor(night / 8);
    const common = {
      plate: npc.vehicle.plate,
      vehicleModel: `${npc.vehicle.make} ${npc.vehicle.model}`,
      licenseCategory: npc.documents.licenseCategory,
      ownerName: npc.name,
      databaseVerified: true,
    };

    const identity: IdentityDocument = {
      id: `${npc.id}-identity`, type: 'identity', ownerFirstName: firstName, ownerLastName: lastName,
      ownerName: npc.name, plate: npc.vehicle.plate, vehicleModel: `${npc.vehicle.make} ${npc.vehicle.model}`,
      licenseCategory: npc.documents.licenseCategory, expiryDate: npc.documents.licenseExpiry,
      photoMatches: true, documentNumber: `ПП ${4100 + Math.abs(npc.name.length * 137)} ${night}${npc.id.length}`,
      issuingAuthority: 'ОВД Северного района', dateOfBirth: `${1955 + (npc.age - 29)}-08-${12 + npc.age % 14}`,
      issueDate: '2018-06-12', vin: `XTA${npc.vehicle.plate.replace(/\s/g, '')}${baseIssue}`,
      vehicleColor: npc.vehicle.color,
    };

    const license: IdentityDocument = {
      id: `${npc.id}-license`, type: 'license', ownerFirstName: firstName, ownerLastName: lastName,
      ...common, expiryDate: npc.documents.licenseExpiry, photoMatches: true,
      documentNumber: `77 ${100000 + npc.name.length * 811} ${night}`,
      issuingAuthority: 'ГИБДД Севертранспорт', issueDate: '2019-03-22', restrictions: ['Без ограничений'],
    };

    const registration: IdentityDocument = {
      id: `${npc.id}-registration`, type: 'registration', ...common,
      expiryDate: '2028-10-01', photoMatches: true, documentNumber: `СТС ${620000 + npc.name.length * 53}`,
      issuingAuthority: 'ГИБДД', issueDate: `${baseIssue - 2}-05-10`, registrationYear: baseIssue - 2,
      vin: identity.vin, vehicleColor: npc.vehicle.color,
    };

    const insurance: IdentityDocument = {
      id: `${npc.id}-insurance`, type: 'insurance', ...common,
      expiryDate: npc.documents.insuranceExpiry, photoMatches: true,
      documentNumber: `ОСАГО ${900000 + npc.name.length * 19}`, issuingAuthority: 'Страховая Линия-04',
    };

    if (!impostor) return { identity, license, registration, insurance };

    if (impostor.type === 'fake-license') {
      license.expiryDate = '2024-01-15';
      license.issuingAuthority = 'Проверка недоступна';
    } else if (impostor.type === 'photo-mismatch') {
      identity.photoMatches = false;
      license.photoMatches = false;
    } else if (impostor.type === 'borrowed-identity') {
      identity.ownerName = impostor.legendName;
      identity.ownerFirstName = splitName(impostor.legendName)[0];
      identity.ownerLastName = splitName(impostor.legendName)[1];
      license.ownerName = impostor.legendName;
      license.ownerFirstName = splitName(impostor.legendName)[0];
      license.ownerLastName = splitName(impostor.legendName)[1];
    } else if (impostor.type === 'fake-registration') {
      registration.plate = `${String.fromCharCode(65 + night)}${String(night).padStart(2, '0')} XX 27`;
      registration.databaseVerified = false;
      registration.vehicleColor = 'Красный';
    } else if (impostor.type === 'contradictory-documents') {
      identity.ownerName = impostor.legendName;
      license.ownerName = npc.name;
      registration.ownerName = impostor.legendName;
      registration.databaseVerified = false;
    }

    return { identity, license, registration, insurance };
  }
}
