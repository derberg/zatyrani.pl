import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('Supabase URL and/or service role key are not set in environment variables.');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);


async function removeMember(id) {
    try {
        const { data, error } = await supabase
            .from('members')
            .delete()
            .eq('id', id)
            .select()

        if (error) {
            console.error('Supabase query error:', error);
            process.exit(1);
        }
        console.log("Successfully deleted")
        console.table(data);
    } catch (e) {
        console.error('Unexpected error:', e);
        process.exit(1);
    }
}

const id = process.env.ID;

if (!id) {
  console.error('Please provide ID as environment variable.');
  process.exit(1);
}
removeMember(id);