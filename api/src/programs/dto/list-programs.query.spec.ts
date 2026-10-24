// class-transformer's @Type reads decorator metadata. The running app gets this from
// @nestjs/common, but this test loads the DTO on its own, so it has to load it itself.
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ListProgramsQuery } from './list-programs.query';

// Runs the same two steps the global ValidationPipe runs (turn the plain query into the
// DTO, then validate with the same options), and returns just the error messages.
async function check(plain: Record<string, unknown>) {
  const dto = plainToInstance(ListProgramsQuery, plain);
  const errors = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return {
    dto,
    messages: errors.flatMap((e) => Object.values(e.constraints ?? {})),
  };
}

describe('ListProgramsQuery', () => {
  it('accepts an empty query and fills in the defaults', async () => {
    const { dto, messages } = await check({});

    expect(messages).toEqual([]);
    expect(dto.page).toBe(1);
    expect(dto.limit).toBe(20);
  });

  it('accepts valid filters, and turns page and limit from text into numbers', async () => {
    const { dto, messages } = await check({
      field: 'Computer Science',
      language: 'English',
      intake: 'summer',
      page: '2',
      limit: '50',
    });

    expect(messages).toEqual([]);
    expect(dto.page).toBe(2);
    expect(dto.limit).toBe(50);
  });

  it('rejects an unknown intake with the allowed values in the message', async () => {
    const { messages } = await check({ intake: 'autumn' });

    expect(messages).toEqual([
      'intake must be one of the following values: winter, summer',
    ]);
  });

  it('rejects an unsupported language and lists the supported ones', async () => {
    const { messages } = await check({ language: 'French' });

    expect(messages).toEqual(['language must be one of: English, German']);
  });

  it.each([
    [{ page: '0' }, 'page must not be less than 1'],
    [{ page: '1.5' }, 'page must be an integer number'],
    [{ limit: '0' }, 'limit must not be less than 1'],
    [{ limit: '101' }, 'limit must not be greater than 100'],
    [{ field: '' }, 'field should not be empty'],
    [{ foo: '1' }, 'property foo should not exist'],
  ])('rejects %j', async (plain, expected) => {
    const { messages } = await check(plain);

    expect(messages).toContain(expected);
  });
});
