export type DocumentKind = 'identity' | 'license' | 'registration' | 'insurance' | 'temporary';

export interface IdentityDocument {
  id: string;
  type: DocumentKind;
  ownerName: string;
  plate: string;
  vehicleModel: string;
  licenseCategory: string;
  expiryDate: string;
  photoMatches: boolean;
  documentNumber?: string;
  issuingAuthority?: string;
  dateOfBirth?: string;
  issueDate?: string;
  restrictions?: string[];
  temporary?: boolean;
  vin?: string;
  ownerFirstName?: string;
  ownerLastName?: string;
  vehicleColor?: string;
  registrationYear?: number;
  databaseVerified?: boolean;
}

export interface DocumentSet {
  identity: IdentityDocument;
  license: IdentityDocument;
  registration: IdentityDocument;
  insurance: IdentityDocument;
  temporary?: IdentityDocument;
}

export interface VerificationIssue {
  code: 'name' | 'plate' | 'model' | 'color' | 'category' | 'expiry' | 'photo' | 'database' | 'owner' | 'vin' | 'issuing-authority' | 'document-number';
  description: string;
}
