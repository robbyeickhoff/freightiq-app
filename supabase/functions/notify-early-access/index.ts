import { handlePublicForm } from "../_shared/public-forms.ts";

Deno.serve((request) => handlePublicForm(request, "early_access"));
