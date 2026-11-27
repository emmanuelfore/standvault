export class ValidationUtils {
  /**
   * Validates Zimbabwe National ID format: NN-NNNNNNXNN or NN-NNNNNNNXNN (No spaces)
   * Examples: 12-345678A12, 12-3456789B12
   */
  static isValidNationalId(id: string): boolean {
    const regex = /^\d{2}-\d{6,7}[A-Z]\d{2}$/i;
    return regex.test(id.trim());
  }

  /**
   * Validates Zimbabwe Phone Number format: +2637... or 07...
   * Supports 71, 77, 78 prefixes
   */
  static isValidPhoneNumber(phone: string): boolean {
    const regex = /^(\+263|0)7[178]\d{7}$/;
    return regex.test(phone.trim());
  }

  /**
   * Validates Email format using standard regex
   */
  static isValidEmail(email: string): boolean {
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return regex.test(email.trim());
  }
}
