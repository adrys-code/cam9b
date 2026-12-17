// The registration catalogue's shapes and arithmetic live with the Edge Functions, because the
// online payment (fee-checkout) computes the amount on the server the same way the app shows it.
// The prices themselves are set per year in Tresoreria (getCatalogue in ./fees).
export * from '../../supabase/functions/_shared/licenceCatalogue';
