import { registerDecorator } from 'class-validator';

// A rule that needs more than the one field: it also sees the whole object, and returns a
// message (wrong) or null (fine). class-validator skips it when the field is left out
// (@IsOptional), so a missing fact is never an error, only a wrong one.
export function Rule(check: (value: any, object: any) => string | null) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'profileRule',
      target: target.constructor,
      propertyName,
      validator: {
        validate: (value, args) => check(value, args?.object) === null,
        defaultMessage: (args) => check(args?.value, args?.object) ?? '',
      },
    });
}
