// The registration catalogue (club fee + licence prices per year) lives with the Edge Functions,
// because the online payment (fee-checkout) computes the amount on the server from the same
// numbers the app shows. Update it there: supabase/functions/_shared/licenceCatalogue.ts.
export * from '../../supabase/functions/_shared/licenceCatalogue';
