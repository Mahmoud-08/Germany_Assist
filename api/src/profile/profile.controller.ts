import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { getContent } from '../content/content.loader';
import { OTHER_UNIVERSITY } from '../content/content.schema';
import { ConvertGradeBody } from './dto/convert-grade.body';
import { ProfileBody } from './dto/profile.body';
import { convertToGermanGrade } from './grade-conversion';
import { DEGREES, FIELD_CATEGORIES, FIELD_TREE } from './profile.rules';

// Thin on purpose. The global ValidationPipe does the checking before this runs, so getting
// here means the profile is valid. Nothing is stored: there are no accounts yet.
@Controller('profile')
export class ProfileController {
  // The answers the form may offer for the two fixed lists, so the form never keeps its own copy.
  // Universities: names only. The anabin status stays in the backend (decided in GM-23b).
  @Get('options')
  options() {
    const universities = getContent().universities.map((u) => ({
      key: u.key,
      name: u.name,
      name_ar: u.name_ar,
    }));
    return {
      degrees: DEGREES,
      // Two levels: the category first, then the specialties inside it (same names as programs).
      fieldCategories: FIELD_CATEGORIES,
      fieldTree: FIELD_TREE,
      universities,
      otherUniversity: OTHER_UNIVERSITY,
    };
  }

  // The grade on the German scale (GM-24). Derived on request, never stored: the profile keeps
  // the grade as the student wrote it. A grade below the pass mark is a normal answer with
  // germanGrade null and a reason, not an error.
  @Post('german-grade')
  @HttpCode(200)
  germanGrade(@Body() body: ConvertGradeBody) {
    return convertToGermanGrade({
      system: body.gradingSystem!,
      grade: body.gpa!,
      minPass: body.minPassGrade,
    });
  }

  @Post('validate')
  @HttpCode(200)
  validate(@Body() body: ProfileBody) {
    return body;
  }
}
