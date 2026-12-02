// Forma común de todas las respuestas paginadas de la API.
export interface Paginated<T> {
  data: T[];
  total: number; // documentos que cumplen el filtro (sin paginar)
  page: number;
  limit: number;
  totalPages: number;
}
