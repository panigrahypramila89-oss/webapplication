/** A person to insure, as the details form names them. */
export type Relation = 'Self' | 'Spouse' | 'Son' | 'Daughter';

export type Member = {
  relation: Relation;
  /** Age in whole years. */
  age: number;
  /** Dummy label used only in test output; never typed into the site. */
  label: string;
};

export type Family = {
  /** Gender of the person buying the policy ("Self"). */
  gender: 'Male' | 'Female';
  members: Member[];
  /** One of the "Popular Cities" shown on the form. */
  city: string;
  /** Dummy full name for the "Save your progress" step. */
  fullName: string;
};

/** Dummy family of four: father 40, mother 33, sons 10 and 5. */
export const FAMILY_OF_FOUR: Family = {
  gender: 'Male',
  members: [
    { relation: 'Self', age: 40, label: 'Father' },
    { relation: 'Spouse', age: 33, label: 'Mother' },
    { relation: 'Son', age: 10, label: 'Elder son' },
    { relation: 'Son', age: 5, label: 'Younger son' },
  ],
  city: 'Bengaluru',
  fullName: 'Test Family User',
};
