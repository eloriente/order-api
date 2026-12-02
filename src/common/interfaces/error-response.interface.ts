// Forma única de TODOS los errores de la API.
export interface ErrorResponse {
  statusCode: number;
  error: string; // texto del código HTTP: "Not Found", "Conflict"...
  message: string | string[]; // array en errores de validación del DTO
  path: string;
  timestamp: string;
}
