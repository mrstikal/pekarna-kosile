'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  IngredientDetailDto,
  IngredientDto,
  IngredientInput,
  IngredientPriceInput,
  IntermediateDto,
  IntermediateInput,
  OperationsDto,
  ProductDto,
  ProductInput,
} from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';

export function ingredientsQueryKey(slug: string) {
  return [slug, 'admin-catalog', 'ingredients'] as const;
}

export function intermediatesQueryKey(slug: string) {
  return [slug, 'admin-catalog', 'intermediates'] as const;
}

export function productsQueryKey(slug: string) {
  return [slug, 'admin-catalog', 'products'] as const;
}

export function useCatalogOperations() {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: [slug, 'admin-catalog', 'operations'],
    queryFn: () => apiFetch<OperationsDto>(slug, '/operations'),
  });
}

export function useIngredients() {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: ingredientsQueryKey(slug),
    queryFn: () => apiFetch<IngredientDto[]>(slug, '/ingredients'),
  });
}

export function useIngredientDetail(id: string) {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: [slug, 'admin-catalog', 'ingredients', id],
    queryFn: () => apiFetch<IngredientDetailDto>(slug, `/ingredients/${id}`),
    enabled: id !== '',
  });
}

export function useCreateIngredient() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: IngredientInput) =>
      apiFetch<IngredientDto>(slug, '/ingredients', { method: 'POST', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ingredientsQueryKey(slug) });
    },
  });
}

export function useUpdateIngredient(id: string) {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: IngredientInput) =>
      apiFetch<IngredientDto>(slug, `/ingredients/${id}`, { method: 'PUT', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ingredientsQueryKey(slug) });
      queryClient.invalidateQueries({ queryKey: [slug, 'admin-catalog', 'ingredients', id] });
    },
  });
}

export function useAddIngredientPrice(id: string) {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: IngredientPriceInput) =>
      apiFetch<IngredientDto>(slug, `/ingredients/${id}/price`, { method: 'POST', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ingredientsQueryKey(slug) });
      queryClient.invalidateQueries({ queryKey: [slug, 'admin-catalog', 'ingredients', id] });
    },
  });
}

export function useIntermediates() {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: intermediatesQueryKey(slug),
    queryFn: () => apiFetch<IntermediateDto[]>(slug, '/intermediates'),
  });
}

export function useIntermediateDetail(id: string) {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: [slug, 'admin-catalog', 'intermediates', id],
    queryFn: () => apiFetch<IntermediateDto>(slug, `/intermediates/${id}`),
    enabled: id !== '' && id !== 'novy',
  });
}

export function useCreateIntermediate() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: IntermediateInput) =>
      apiFetch<IntermediateDto>(slug, '/intermediates', { method: 'POST', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: intermediatesQueryKey(slug) });
    },
  });
}

export function useUpdateIntermediate(id: string) {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: IntermediateInput) =>
      apiFetch<IntermediateDto>(slug, `/intermediates/${id}`, { method: 'PUT', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: intermediatesQueryKey(slug) });
      queryClient.invalidateQueries({ queryKey: [slug, 'admin-catalog', 'intermediates', id] });
    },
  });
}

export function useProducts() {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: productsQueryKey(slug),
    queryFn: () => apiFetch<ProductDto[]>(slug, '/products'),
  });
}

export function useProductDetail(id: string) {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: [slug, 'admin-catalog', 'products', id],
    queryFn: () => apiFetch<ProductDto>(slug, `/products/${id}`),
    enabled: id !== '' && id !== 'novy',
  });
}

export function useCreateProduct() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ProductInput) =>
      apiFetch<ProductDto>(slug, '/products', { method: 'POST', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: productsQueryKey(slug) });
    },
  });
}

export function useUpdateProduct(id: string) {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ProductInput) =>
      apiFetch<ProductDto>(slug, `/products/${id}`, { method: 'PUT', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: productsQueryKey(slug) });
      queryClient.invalidateQueries({ queryKey: [slug, 'admin-catalog', 'products', id] });
    },
  });
}
