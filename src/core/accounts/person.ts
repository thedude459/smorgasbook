/** Someone with an account. Never carries the password, not even hashed. */
export interface Person {
  id: string;
  name: string;
  /** Lower case, so that one address cannot have two accounts. */
  email: string;
  isHost: boolean;
  createdAt: Date;
}
